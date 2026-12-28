"use strict";
(() => {
const $ = s => document.querySelector(s);
const C = window.Core;
const h = v => String(v ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const norm = v => String(v??"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
const contains=(v,q)=>norm(v).includes(norm(q));
const money = v => C.money(Number(v)||0);
const dec = v => ((Number(v)||0)/100).toFixed(2);
const today = () => C.today();
const date = v => v ? h(String(v).slice(0,10).split("-").reverse().join("/")) : "—";
const dayShift=(str,offset)=>{const d=new Date(str+"T12:00:00");d.setDate(d.getDate()+offset);return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0")};
const byDate = (a,b)=>String(b.date||"").localeCompare(String(a.date||""))||String(b.createdAt||"").localeCompare(String(a.createdAt||""));
const icons={
 dashboard:'<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
 sales:'<path d="M6 7h12l1.5 14h-15L6 7Z"/><path d="M9 9V6a3 3 0 0 1 6 0v3"/>',
 stock:'<path d="m12 3 9 5-9 5-9-5 9-5Zm-9 5v9l9 5 9-5V8M12 13v9"/>',
 clients:'<circle cx="9" cy="8" r="3"/><path d="M2 21v-2a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v2M16 5a3 3 0 1 1 0 6m2 3a5 5 0 0 1 4 5v2"/>',
 finance:'<path d="M3 20h18M5 16v-4m5 4V8m5 8V5m5 11V2"/>',
 settings:'<circle cx="12" cy="12" r="3"/><path d="m19.4 15 .1.2 1.2 2-3 3-2-1.2-.2-.1-1.5.6-.5 2.5h-4l-.5-2.5-1.5-.6-.2.1-2 1.2-3-3 1.2-2 .1-.2-.6-1.5L1 13v-4l2.5-.5.6-1.5-.1-.2-1.2-2 3-3 2 1.2.2.1 1.5-.6L10 0h4l.5 2.5 1.5.6.2-.1 2-1.2 3 3-1.2 2-.1.2.6 1.5L23 9v4l-2.5.5-.6 1.5Z" transform="translate(.5 1) scale(.95)"/>',
 more:'<circle cx="5" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="19" cy="12" r="1.5"/>',
 plus:'<path d="M12 5v14M5 12h14"/>',
 box:'<path d="M5 6h14v14H5zM3 3h18v3H3zM9 10h6"/>'
};
const icon = name => '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">'+(icons[name]||icons.box)+'</svg>';
const nav=[
 ["dashboard","Início","MONKEY GESTÃO"],["stock","Estoque","PRODUTOS"],["new-sale","Vender","VENDA"],["clients","Clientes","CRM"],["finance","Caixa","FINANCEIRO"]
];
let db;
let startupError="";
try { db=C.load(); } catch(e){startupError=e.message||String(e);db=C.empty();}
let state={clientFilter:"all",clientSearch:"",stockSearch:"",stockFilter:"all",stockTab:"inventory",saleSearch:"",saleStatus:"all",saleStart:"",saleEnd:"",financeSearch:"",financeMode:"month",financeMonth:today().slice(0,7),financeYear:today().slice(0,4)};
const subpages={sales:["sales","Vendas","HISTÓRICO"],settings:["settings","Ajustes","CONFIGURAÇÕES"],more:["more","Mais","RECURSOS"]};
const expanded=new Map();
let page="dashboard", timer, syncToken="", revision=null, syncMessage="";
const toast=(msg,error=false)=>{const t=$("#toast");t.textContent=msg;t.className=error?"show error":"show";if(error&&$("#dialog")?.open){let err=$("#dialog-body .form-error");if(!err){err=document.createElement("div");err.className="notice error form-error";err.setAttribute("role","alert");$("#dialog-body").prepend(err);}err.textContent=msg;err.hidden=false;}clearTimeout(timer);timer=setTimeout(()=>t.className="",5500)};
const action=(name,label,id="",classes="secondary small",title="")=>'<button type="button" class="'+classes+'" data-action="'+h(name)+'"'+(id?' data-id="'+h(id)+'"':'')+(title?' title="'+h(title)+'" aria-label="'+h(title)+'"':'')+'>'+h(label)+'</button>';
const pill=(label,tone="")=>'<span class="pill '+tone+'">'+h(label)+'</span>';
const empty=(msg,btn="")=>'<div class="empty">'+icon("box")+'<span>'+h(msg)+'</span>'+btn+'</div>';
const table=(cols,rows)=>'<div class="table-wrap"><table role="table"><thead role="rowgroup"><tr role="row">'+cols.map(x=>'<th role="columnheader" scope="col">'+h(x)+'</th>').join("")+'</tr></thead><tbody role="rowgroup">'+rows.map(row=>'<tr role="row">'+row.map((cell,i)=>'<td role="cell" data-label="'+h(cols[i])+'">'+cell+'</td>').join("")+'</tr>').join("")+'</tbody></table></div>';
const metric=(label,val,foot="",tone="")=>'<div class="card"><div class="metric-label">'+h(label)+'</div><div class="metric-value '+tone+'">'+h(val)+'</div>'+(foot?'<div class="subtle">'+h(foot)+'</div>':'')+'</div>';
const mini=(label,val)=>'<div class="mini-stat"><span class="small-text muted">'+h(label)+'</span><strong>'+h(val)+'</strong></div>';
const productName=p=>[p?.brand,p?.model,p?.flavor].filter(Boolean).join(" · ");
const clientName=id=>db.clients.find(c=>c.id===id)?.name||"Venda avulsa";
const totalSale=s=>s.items.reduce((sum,i)=>sum+i.price*i.qty,0);
const totalUnits=s=>s.items.reduce((sum,i)=>sum+i.qty,0);
const saleCost=s=>s.items.reduce((sum,i)=>sum+i.cost*i.qty,0)+(s.add||0)+(s.freight||0);
const statusClient=s=>s.active?pill("Ativo","green"):s.lastDate?pill("Arquivado","amber"):pill("Sem compra confirmada");
const endMonth=m=>{const [y,mo]=m.split("-").map(Number);return m+"-"+new Date(y,mo,0).getDate()};
const period=()=>state.financeMode==="year"?[state.financeYear+"-01-01",state.financeYear+"-12-31"]:[state.financeMonth+"-01",endMonth(state.financeMonth)];
const validStock=p=>!p.archived && !p.archivedAt;
const rowText=(a,b)=>'<div class="table-main">'+h(a)+'</div>'+(b?'<div class="table-sub">'+h(b)+'</div>':'');
const seg=(key,items)=>'<div class="segmented">'+items.map(([value,label])=>'<button type="button" class="'+(state[key]===value?"active":"")+'" data-filter="'+key+'" data-value="'+value+'" aria-pressed="'+(state[key]===value)+'">'+h(label)+'</button>').join("")+'</div>';
const compact=(items)=>'<div class="compact-metrics">'+items.map(([label,value])=>mini(label,value)).join("")+'</div>';
const listWrap=(html)=>'<div class="screen-list">'+html+'</div>';
const labelValue=(label,value)=>'<span class="list-meta-item"><span>'+h(label)+'</span> <strong>'+h(value)+'</strong></span>';
const filterPanel=(key,label,content,initial=false)=>'<details class="filter-panel" data-expand="'+h(key)+'" '+((expanded.has(key)?expanded.get(key):initial)?'open':'')+'><summary>'+h(label)+'</summary><div class="filter-body">'+content+'</div></details>';
const detailOpen=(key,initial=false)=>expanded.has(key)?expanded.get(key):initial;
const menuRow=(id,title,sub)=>'<button type="button" class="menu-row" data-action="navigate" data-id="'+h(id)+'">'+icon(id)+'<span class="menu-info"><strong>'+h(title)+'</strong><span>'+h(sub)+'</span></span><span class="menu-chevron" aria-hidden="true">›</span></button>';
const listButton=(name,label,id,classes="secondary")=>action(name,label,id,classes);
const search=(key,placeholder)=>'<input class="search" type="search" data-state="'+key+'" value="'+h(state[key])+'" placeholder="'+h(placeholder)+'" aria-label="'+h(placeholder)+'">';
const labelInput=(label,name,value="",type="text",opt="")=>'<label>'+h(label)+'<input name="'+name+'" type="'+type+'" value="'+h(value)+'" '+opt+'></label>';
const opts=(items,current)=>items.map(([v,l])=>'<option value="'+h(v)+'" '+(String(v)===String(current)?"selected":"")+'>'+h(l)+'</option>').join("");
const fieldSelect=(label,name,items,value="")=>'<label>'+h(label)+'<select name="'+name+'">'+opts(items,value)+'</select></label>';
const note=(name,val="")=>'<label class="full">Observações<textarea name="'+name+'" rows="2">'+h(val)+'</textarea></label>';
const formFooter=(label="Salvar")=>'<div class="form-actions"><button type="button" data-action="close-dialog" class="secondary">Cancelar</button><button type="submit" class="primary">'+h(label)+'</button></div>';
function persist(next,msg="Dados salvos",allowRestore=false){if(startupError&&!allowRestore)throw Error("Dados locais inválidos. Restaure um backup antes de alterar o sistema.");if(!startupError&&JSON.stringify(C.load())!==JSON.stringify(db))throw Error("Os dados mudaram em outra aba. Recarregue a página antes de salvar.");C.validate(next);const saved=C.save(next);if(saved===false)throw Error("Não foi possível salvar neste aparelho.");db=next;startupError="";render();toast(msg);}
function dialog(title,html,onSubmit){$("#dialog-title").textContent=title;$("#dialog-body").innerHTML=html;const d=$("#dialog");if(!d.open)d.showModal();d.scrollTop=0;$("#dialog-body").scrollTop=0;$("#dialog-close").focus?.({preventScroll:true});const form=d.querySelector("form");if(form&&onSubmit)form.addEventListener("submit",ev=>{ev.preventDefault();if(!form.isConnected)return;try{onSubmit(new FormData(form),form);}catch(e){toast(e.message||String(e),true);const err=form.querySelector(".form-error");if(err){err.textContent=e.message||String(e);err.hidden=false;}}});}
const close=()=>{if($("#dialog").open)$("#dialog").close()};
const requestClose=()=>{if($("#sale-form")?.querySelector(".line-item")&&!confirm("Descartar os itens que ainda não foram salvos?"))return;close();};
const finish=(next,msg)=>{persist(next,msg);close()};
function tableHistory(sales,includeCustomer=true,withActions=true){return sales.length?listWrap(sales.map(s=>{
 const cancelled=s.status==="cancelled",summary=s.items.map(i=>productName(i)+" × "+i.qty).join(" · ");
 return '<article class="list-card sale-card"><div class="list-top"><div class="list-info"><div class="list-title">'+h(includeCustomer?clientName(s.clientId):date(s.date))+'</div><div class="list-sub">'+(includeCustomer?date(s.date)+' · ':"")+h(s.payment||"Pagamento não informado")+'</div></div><div class="list-value">'+money(totalSale(s))+'</div></div><div class="list-meta">'+(cancelled?pill("Cancelada","red"):pill("Confirmada","green"))+labelValue("Unidades",totalUnits(s))+'</div><p class="item-summary">'+h(summary)+'</p>'+(withActions?'<div class="list-actions">'+listButton("view-sale","Ver detalhes",s.id)+(cancelled?"":listButton("edit-sale","Editar",s.id))+'</div>':"")+'</article>';
 }).join("")):empty("Nenhuma venda encontrada.");}
function dashboard(){
 const s=C.stats(db),start=dayShift(today(),-29),fin=C.finance(db,start,today());
 const todaySales=db.sales.filter(x=>x.status==="active"&&x.date===today());
 const revenue=todaySales.reduce((t,x)=>t+totalSale(x),0),units=todaySales.reduce((t,x)=>t+totalUnits(x),0);
 const recent=db.sales.slice().sort(byDate).slice(0,4),products=db.products.filter(validStock),low=products.filter(p=>p.qty<=(p.min??1)).sort((a,b)=>a.qty-b.qty);
 const totals=Array.from({length:30},(_,i)=>db.sales.filter(x=>x.status==="active"&&x.date===dayShift(start,i)).length),max=Math.max(1,...totals);
 const available=products.reduce((t,p)=>t+p.qty,0),zero=low.filter(p=>p.qty===0).length,lowQty=low.length-zero;
 const shortcut=(a,id,title,sub,ic)=>'<button type="button" class="home-action" data-action="'+a+'" data-id="'+h(id)+'">'+icon(ic)+'<span><strong>'+h(title)+'</strong><small>'+h(sub)+'</small></span><span class="menu-chevron" aria-hidden="true">›</span></button>';
 return '<section class="home-primary"><div class="section-head"><div><h2>Hoje</h2><p>'+date(today())+'</p></div>'+action("navigate","Ver caixa","finance","secondary small")+'</div><div class="home-sales-summary"><div class="home-main-value"><span>Receita de vendas</span><strong>'+money(revenue)+'</strong></div>'+compact([["Vendas",todaySales.length],["Unidades",units]])+'</div><button type="button" class="primary home-new-sale" data-action="new-sale">'+icon("plus")+' Nova venda</button><p class="integration-line">Uma venda atualiza estoque, cliente e caixa automaticamente.</p></section>'+
 '<section class="screen-section"><div class="section-head"><h2>Acesso rápido</h2></div><div class="home-action-grid">'+shortcut("new-client","","Novo cliente","Cadastrar contatos","clients")+shortcut("navigate","stock","Estoque",available+" unidades disponíveis","stock")+shortcut("navigate","sales","Vendas","Consultar ou corrigir","sales")+shortcut("new-entry","","Novo lançamento","Receita ou despesa","finance")+'</div></section>'+
 (low.length?'<section class="screen-section"><div class="section-head"><h2>Atenção no estoque</h2>'+action("stock-attention","Ver todos","","secondary small")+'</div><div class="home-action-grid">'+(zero?shortcut("stock-zero","","Sem estoque",zero+" variações","stock"):"")+(lowQty?shortcut("stock-low","","Estoque baixo",lowQty+" variações","stock"):"")+'</div></section>':"")+
 '<section class="screen-section"><div class="section-head"><h2>Últimas vendas</h2>'+action("navigate","Ver todas","sales","secondary small")+'</div><div class="home-recent">'+(recent.length?recent.map(x=>'<button type="button" class="home-row" data-action="view-sale" data-id="'+h(x.id)+'"><span class="home-row-icon">'+icon("sales")+'</span><span class="list-info"><strong>'+h(clientName(x.clientId))+'</strong><span class="list-sub">'+date(x.date)+' · '+totalUnits(x)+' un.'+(x.status==="cancelled"?" · Cancelada":"")+'</span></span><strong class="list-value">'+money(totalSale(x))+'</strong><span class="menu-chevron" aria-hidden="true">›</span></button>').join(""):empty("Nenhuma venda registrada."))+'</div></section>'+
 '<section class="overview-hero"><div class="section-head"><div><h2>Últimos 30 dias</h2><p>'+date(start)+' a '+date(today())+'</p></div></div><div class="metrics summary-pair">'+metric("Receita de vendas",money(fin.revenue),"Integradas e legadas","positive")+metric("Lucro líquido",money(fin.profit),"Receitas menos custos e despesas",fin.profit>=0?"positive":"negative")+'</div>'+compact([["Clientes ativos",s.active],["Novos cadastros",s.newClients],["Unidades vendidas",s.units30],["Clientes recorrentes",s.recurring]])+'<div class="list-actions">'+action("navigate","Ver clientes","clients")+action("navigate","Ver financeiro","finance")+'</div></section>'+filterPanel("dash-stats","Mais indicadores",compact([["Vendas confirmadas",s.visits30],["Clientes arquivados",s.archived],["Variações em atenção",low.length]])+'<h3>Vendas por dia</h3><div class="chart" aria-label="Vendas dos últimos 30 dias">'+totals.map((n,i)=>'<div title="'+date(dayShift(start,i))+': '+n+' vendas" style="height:'+Math.max(2,n/max*90)+'px"></div>').join("")+'</div><div class="chart-labels"><span>'+date(start)+'</span><span>'+date(today())+'</span></div>');
}
function clientResults(){
 let list=db.clients.map(c=>({c,s:C.clientStats(db,c.id)})).filter(({c,s})=>contains([c.name,c.phone,c.notes].join(" "),state.clientSearch)&&({all:true,active:s.active,new:s.isNew,recurring:s.recurring,archived:!s.active&&!!s.lastDate,never:!s.lastDate}[state.clientFilter]));
 list.sort((a,b)=>String(b.s.lastDate||"").localeCompare(String(a.s.lastDate||""))||a.c.name.localeCompare(b.c.name,"pt-BR"));
 return '<div class="result-count">'+list.length+' '+(list.length===1?"cliente":"clientes")+'</div>'+(list.length?listWrap(list.map(({c,s})=>'<button type="button" class="list-card client-card client-open" data-action="view-client" data-id="'+h(c.id)+'"><div class="list-top"><div class="list-info"><div class="list-title">'+h(c.name)+'</div><div class="list-sub">'+h(c.phone||"Sem telefone")+'</div></div><div class="list-value">'+money(s.spent30)+'</div><span class="menu-chevron" aria-hidden="true">›</span></div><div class="list-meta">'+statusClient(s)+(s.isNew?' '+pill("Novo","green"):"")+labelValue("Un. / 30 dias",s.units30)+labelValue("Compras",s.visits30)+'</div><div class="list-sub">Última compra: '+date(s.lastDate)+(s.daysSince!=null?' · '+h(s.daysSince+" dias atrás"):"")+'</div></button>').join("")):empty("Nenhum cliente encontrado.",action("new-client","+ Cadastrar cliente")));
}
function clients(){
 const ss=C.stats(db);
 const options=[["all","Todos"],["active","Ativos"],["new","Novos"],["recurring","Recorrentes"],["archived","Arquivados"],["never","Sem compra"]];
 return '<section class="screen-section"><div class="section-head"><div><h2>Carteira de clientes</h2><p>Compras dos últimos 30 dias</p></div>'+action("new-client","+ Novo","","primary")+'</div><div class="toolbar">'+search("clientSearch","Buscar nome ou telefone")+'</div>'+compact([["Ativos",ss.active],["Novos cadastros",ss.newClients],["Recorrentes",ss.recurring],["Arquivados",ss.archived]])+
 '<div class="toolbar"><label class="compact-filter">Mostrar<select data-state="clientFilter" aria-label="Filtrar clientes">'+opts(options,state.clientFilter)+'</select></label></div><div id="client-results">'+clientResults()+'</div></section>';
}
function clientDialog(id=""){
 const c=db.clients.find(c=>c.id===id)||{};
 dialog(id?"Editar cliente":"Novo cliente",'<form><div class="form-grid">'+labelInput("Nome","name",c.name||"","text","required maxlength=140")+labelInput("Telefone","phone",c.phone||"","tel","maxlength=35")+labelInput("Data de cadastro","createdAt",c.createdAt??(id?"":today()),"date",'max="'+today()+'"')+note("notes",c.notes)+'</div><div class="notice error form-error" hidden></div>'+formFooter("Salvar cliente")+'</form>',f=>{const data={name:f.get("name"),phone:f.get("phone"),createdAt:f.get("createdAt")||null,notes:f.get("notes")};finish(id?C.updateClient(db,id,data):C.addClient(db,data),"Cliente salvo.");});
}
function viewClient(id){
 const c=db.clients.find(x=>x.id===id);if(!c)return;
 const s=C.clientStats(db,id),legacy=c.legacy||[];
 dialog("Ficha do cliente",'<div class="stack"><div class="section-head"><div><h2>'+h(c.name)+'</h2><p>'+h(c.phone||"Sem telefone")+'</p></div>'+statusClient(s)+'</div><div class="list-actions">'+action("edit-client","Editar cadastro",id,"secondary")+action("new-sale","Nova venda",id,"primary")+'</div><section class="screen-section"><div class="section-head"><h3>Últimos 30 dias</h3></div>'+compact([["Última compra",date(s.lastDate)],["Dias sem comprar",s.daysSince??"—"],["Unidades",s.units30],["Compras",s.visits30],["Gasto no período",money(s.spent30)]])+'</section>'+
 (c.notes?'<div class="notice">'+h(c.notes)+'</div>':"")+'<section class="screen-section"><div class="section-head"><h3>Produtos dos últimos 30 dias</h3></div>'+((s.items30||[]).length?listWrap(s.items30.map(i=>'<article class="list-card"><div class="list-top"><div class="list-info"><div class="list-title">'+h(productName(i))+'</div><div class="list-sub">'+h(i.qty)+' unidades</div></div><div class="list-value">'+money(i.spent)+'</div></div></article>').join("")):empty("Nenhum produto comprado no período."))+'</section>'+
 filterPanel("client-lifetime-"+id,"Resumo de todo o histórico",compact([["Cadastro",date(c.createdAt)],["Primeira compra",date(s.firstDate)],["Total de unidades",s.unitsTotal],["Compras totais",s.visitsTotal],["Total gasto",money(s.spentTotal)]]))+
 ((legacy.length||(s.legacyDates||[]).length)?filterPanel("client-legacy-"+id,"Histórico parcial importado",'<div class="notice warn">O programa antigo guardava somente a data inicial e o contador do cartão. Esses dados não entram nos indicadores atuais.<br>'+legacy.map(l=>"Data inicial: "+date(l.startDate)+" · Contador antigo: "+h(l.purchases??"—")).join("<br>")+(legacy.length?"":(s.legacyDates||[]).map(date).join(", "))+'</div>'):"")+
 '<section class="screen-section"><div class="section-head"><h3>Histórico completo de vendas</h3></div>'+tableHistory(db.sales.filter(s=>s.clientId===id).sort(byDate),false,true)+'</section><div class="form-actions">'+action("edit-client","Editar cadastro",id,"secondary")+action("new-sale","Registrar venda",id,"primary")+'</div></div>');
}
function stockResults(){
 const prods=db.products.filter(validStock);
 const brands=[...new Set([...(db.catalog?.brands||[]).map(b=>typeof b==="string"?b:b.name),...db.catalog?.models?.map(m=>m.brand)||[],...prods.map(p=>p.brand)])].filter(Boolean).sort();
 const visibleProds=prods.filter(p=>contains(productName(p),state.stockSearch)&&({all:true,attention:p.qty<=(p.min??1),low:p.qty>0&&p.qty<=(p.min??1),zero:p.qty===0}[state.stockFilter]));
 if(state.stockTab==="history"){
  const history=db.movements.slice().sort(byDate).filter(m=>contains((productName(m)||productName(db.products.find(p=>p.id===m.productId))||m.productId)+" "+m.reason,state.stockSearch));
  return history.length?listWrap(history.map(m=>'<article class="list-card"><div class="list-top"><div class="list-info"><div class="list-title">'+h(productName(m)||productName(db.products.find(p=>p.id===m.productId))||m.productId)+'</div><div class="list-sub">'+date(m.date)+' · '+h(m.reason)+'</div></div>'+pill((m.delta>0?"+":"")+m.delta+" un.",m.delta>0?"green":"amber")+'</div></article>').join("")):empty("Nenhuma movimentação registrada.");
 }
 if(state.stockTab==="archived"){
  const archived=db.products.filter(p=>!validStock(p)&&contains(productName(p),state.stockSearch));
  return archived.length?listWrap(archived.map(p=>'<article class="list-card"><div class="list-top"><div class="list-info"><div class="list-title">'+h(productName(p))+'</div><div class="list-sub">Arquivada · '+h(p.qty)+' un.</div></div></div><div class="list-actions">'+listButton("restore-product","Reativar",p.id)+listButton("stock-plus","Ajustar estoque",p.id)+'</div></article>').join("")):empty("Nenhuma variação arquivada.");
 }
 const productRows=ps=>ps.map(p=>'<div class="stock-row"><div class="stock-info"><div class="list-title">'+h(p.flavor)+'</div><div class="list-sub">Venda '+money(p.price)+'</div><div class="list-meta">'+pill(p.qty+" un.",p.qty===0?"red":p.qty<=(p.min??1)?"amber":"green")+'</div></div><div class="stock-actions">'+action("stock-subtract","−",p.id,"secondary stock-step","Registrar saída de estoque")+action("stock-add","+",p.id,"secondary stock-step","Registrar entrada de estoque")+action("view-product","Detalhes",p.id,"secondary stock-edit")+'</div></div>').join("");
 let groupIndex=0;
 const group=brands.map(brand=>{
  const models=[...new Set([...(db.catalog?.models||[]).filter(m=>m.brand===brand).map(m=>m.model),...prods.filter(p=>p.brand===brand).map(p=>p.model)])].sort();
  if(!models.length&&state.stockFilter==="all"&&contains(brand,state.stockSearch))return '<article class="list-card"><div class="section-head"><h3>'+h(brand)+'</h3>'+action("new-model","+ Modelo",brand)+'</div><p class="small-text muted">Marca sem modelos cadastrados.</p></article>';
  return models.map(model=>{
   const items=visibleProds.filter(p=>p.brand===brand&&p.model===model),meta=(db.catalog?.models||[]).find(m=>m.brand===brand&&m.model===model);
   if(!items.length&&(state.stockFilter!=="all"||!contains(brand+" "+model,state.stockSearch)))return "";
   const key="stock-model-"+encodeURIComponent(JSON.stringify([brand,model])),first=groupIndex++===0;
   const open=state.stockSearch||state.stockFilter!=="all"||detailOpen(key,first);
   return '<details class="stock-model stock-flat-model" data-expand="'+h(key)+'" '+(open?"open":"")+'><summary><span>'+h(brand+" "+model)+'</span><span class="muted small-text">'+items.reduce((v,p)=>v+p.qty,0)+' un.</span></summary><div class="group-body">'+(meta?'<div class="list-sub">Custo padrão '+money(meta.cost)+'</div>':"")+(items.length?'<div class="stock-rows">'+productRows(items)+'</div>':empty("Modelo sem variações cadastradas."))+'<div class="list-actions">'+action("new-variant","+ Variação",encodeURIComponent(JSON.stringify([brand,model])))+action("edit-model","Editar modelo",encodeURIComponent(JSON.stringify([brand,model])))+'</div></div></details>';
  }).join("");
 }).join("");
 return '<div class="result-count">'+visibleProds.length+' variações contabilizadas</div><div class="groups">'+(group||empty("Nenhum produto encontrado.",action("new-product","+ Cadastrar produto")))+'</div>';
}
function inventory(){
 const prods=db.products.filter(validStock),total=prods.reduce((t,p)=>t+p.qty,0),val=prods.reduce((t,p)=>t+p.qty*p.cost,0),low=prods.filter(p=>p.qty>0&&p.qty<=(p.min??1)).length,zero=prods.filter(p=>p.qty===0).length;
 const filters=[["all","Todos"],["attention","Atenção"],["low","Estoque baixo"],["zero","Sem estoque"]];
 return '<section class="screen-section"><div class="section-head"><div><h2>Seus produtos</h2><p>Marcas, modelos e variações</p></div>'+action("new-product","+ Produto","","primary")+'</div><div class="toolbar">'+search("stockSearch","Buscar marca, modelo ou sabor")+'</div>'+compact([["Unidades disponíveis",total],["Valor em estoque",money(val)],["Estoque baixo",low],["Sem estoque",zero]])+
 '<div class="toolbar">'+seg("stockTab",[["inventory","Produtos"],["history","Movimentos"],["archived","Arquivados"]])+'</div>'+(state.stockTab==="inventory"?'<div class="toolbar"><label class="compact-filter">Mostrar<select data-state="stockFilter" aria-label="Filtrar estoque">'+opts(filters,state.stockFilter)+'</select></label>'+filterPanel("stock-add-menu","Catálogo",'<div class="list-actions">'+action("new-brand","+ Marca")+action("new-model","+ Modelo")+'</div>')+'</div>':"")+'<div id="stock-results">'+stockResults()+'</div></section>';
}
function viewProduct(id){
 const p=db.products.find(x=>x.id===id);if(!p)return;
 const moves=db.movements.filter(x=>x.productId===id).sort(byDate).slice(0,12);
 dialog("Produto",'<div class="stack"><div class="section-head"><div><h2>'+h(productName(p))+'</h2><p>Controle de estoque</p></div>'+pill(p.qty+" un.",p.qty===0?"red":"green")+'</div>'+compact([["Custo",money(p.cost)],["Preço de venda",money(p.price)],["Estoque mínimo",p.min??1]])+'<div class="list-actions">'+action("stock-add","+ Entrada",id)+action("stock-subtract","− Saída",id)+(validStock(p)&&p.qty>0?action("sell-product","Vender",id,"primary"):"")+'</div><div class="list-actions">'+action("edit-product","Editar cadastro",id)+(validStock(p)&&p.qty===0?action("archive-product","Arquivar",id):(!validStock(p)?action("restore-product","Reativar",id):""))+'</div><section class="screen-section"><div class="section-head"><h3>Movimentos recentes</h3></div>'+(moves.length?listWrap(moves.map(m=>'<article class="list-card"><div class="list-top"><div class="list-info"><div class="list-title">'+h(m.reason)+'</div><div class="list-sub">'+date(m.date)+'</div></div>'+pill((m.delta>0?"+":"")+m.delta+" un.",m.delta>0?"green":"amber")+'</div>'+(m.saleId?action("view-sale","Ver venda",m.saleId):"")+'</article>').join("")):empty("Nenhuma movimentação registrada."))+'</section></div>');
}
function productDialog(id="",defaults={}){
 const p=db.products.find(x=>x.id===id)||defaults;
 const brandList=[...new Set([...(db.catalog?.brands||[]),...db.products.map(p=>p.brand)])].filter(x=>typeof x==="string");
 const modelList=[...new Set([...(db.catalog?.models||[]).map(m=>m.model),...db.products.map(p=>p.model)])];
 dialog(id?"Editar produto":"Cadastrar produto",'<form><div class="form-grid">'+labelInput("Marca","brand",p.brand||"","text","required list=brands")+labelInput("Modelo","model",p.model||"","text","required list=models")+labelInput("Variação / sabor","flavor",p.flavor||"","text","required")+(id?labelInput("Quantidade atual (alterar em + / −)","qty",p.qty||0,"number","readonly"):labelInput("Estoque inicial","qty",p.qty||0,"number","required min=0 step=1"))+labelInput("Custo unitário (R$)","cost",dec(p.cost),"number","required min=0 step=0.01")+labelInput("Preço padrão (R$)","price",dec(p.price),"number","required min=0 step=0.01")+labelInput("Quantidade mínima","min",p.min??1,"number","required min=0 step=1")+'</div><datalist id="brands">'+brandList.map(b=>'<option value="'+h(b)+'">').join("")+'</datalist><datalist id="models">'+modelList.map(m=>'<option value="'+h(m)+'">').join("")+'</datalist><div class="notice error form-error" hidden></div>'+formFooter("Salvar produto")+'</form>',f=>{const data={brand:f.get("brand"),model:f.get("model"),flavor:f.get("flavor"),qty:Number(f.get("qty")),cost:C.cents(f.get("cost")),price:C.cents(f.get("price")),min:Number(f.get("min"))};if(id)delete data.qty;const meta=(db.catalog?.models||[]).find(m=>norm(m.brand)===norm(data.brand)&&norm(m.model)===norm(data.model));if(meta&&meta.cost!==data.cost&&!confirm("Este custo é compartilhado por todas as variantes do modelo. Atualizar o custo padrão?"))return;finish(id?C.updateProduct(db,id,data):C.addProduct(db,data),"Produto salvo.");});
 const form=$("#dialog-body form");if(!id){const prefill=()=>{const meta=(db.catalog?.models||[]).find(m=>norm(m.brand)===norm(form.elements.brand.value.trim())&&norm(m.model)===norm(form.elements.model.value.trim()));if(meta){form.elements.cost.value=dec(meta.cost);form.elements.price.value=dec(meta.price);form.elements.min.value=meta.min;}};form.elements.brand.addEventListener("change",prefill);form.elements.model.addEventListener("change",prefill);}
}
function catalogDialog(kind,brand="",model=""){
 const p=(db.catalog?.models||[]).find(x=>x.brand===brand&&x.model===model)||{};
 const html=kind==="brand"?labelInput("Nome da marca","brand","","text","required maxlength=100"):labelInput("Marca","brand",brand,"text",model?"required readonly":"required")+labelInput("Modelo","model",model,"text",model?"required readonly":"required")+labelInput("Custo unitário padrão (R$)","cost",dec(p.cost),"number","required min=0 step=0.01")+labelInput("Preço padrão (R$)","price",dec(p.price),"number","required min=0 step=0.01")+labelInput("Estoque mínimo","min",p.min??1,"number","required min=0 step=1");
 dialog(kind==="brand"?"Nova marca":model?"Editar modelo":"Novo modelo",'<form><div class="form-grid">'+html+'</div><div class="notice error form-error" hidden></div>'+formFooter()+'</form>',f=>{const next=kind==="brand"?C.addCatalogBrand(db,f.get("brand")):C.upsertCatalogModel(db,{brand:f.get("brand"),model:f.get("model"),cost:C.cents(f.get("cost")),price:C.cents(f.get("price")),min:Number(f.get("min"))});finish(next,"Catálogo salvo.");});
}
function stockDialog(id,operation="1"){
 const p=db.products.find(x=>x.id===id);if(!p)return;
 dialog("Ajustar estoque",'<form><p>'+h(productName(p))+'<br><strong>'+p.qty+' unidades disponíveis</strong></p><div class="form-grid">'+fieldSelect("Operação","operation",[["1","Entrada de unidades"],["-1","Saída / ajuste de unidades"]],operation)+labelInput("Quantidade","qty",1,"number","required min=1 step=1")+labelInput("Data","date",today(),"date",'required max="'+today()+'"')+labelInput("Motivo","reason","","text","required maxlength=200")+'</div><div class="notice">Saídas desta tela são ajustes de estoque. Para compras de clientes use Vendas.</div><div class="notice error form-error" hidden></div>'+formFooter("Confirmar ajuste")+'</form>',f=>finish(C.adjustStock(db,id,Number(f.get("operation"))*Number(f.get("qty")),f.get("reason"),f.get("date")),"Estoque atualizado."));
}
function saleResults(){
 const list=db.sales.filter(s=>(state.saleStatus==="all"||s.status===state.saleStatus)&&(!state.saleStart||s.date>=state.saleStart)&&(!state.saleEnd||s.date<=state.saleEnd)&&contains(clientName(s.clientId)+" "+s.items.map(productName).join(" ")+" "+(s.payment||""),state.saleSearch)).sort(byDate);
 const active=list.filter(s=>s.status==="active");
 return '<div class="metrics summary-pair">'+metric("Receita",money(active.reduce((v,s)=>v+totalSale(s),0)),"Filtro atual","positive")+metric("Lucro das vendas",money(active.reduce((v,s)=>v+totalSale(s)-saleCost(s),0)))+'</div>'+compact([["Confirmadas",active.length],["Unidades vendidas",active.reduce((v,s)=>v+totalUnits(s),0)]])+'<div class="result-count">'+list.length+' '+(list.length===1?"venda":"vendas")+'</div>'+tableHistory(list);
}
function sales(){
 const hasDates=Boolean(state.saleStart||state.saleEnd);
 return '<section class="screen-section"><div class="section-head"><div><h2>Histórico de vendas</h2><p>Vendas e indicadores integrados.</p></div>'+action("new-sale","+ Nova","","primary")+'</div><div class="toolbar">'+search("saleSearch","Buscar cliente ou produto")+'</div><div class="toolbar">'+seg("saleStatus",[["all","Todas"],["active","Confirmadas"],["cancelled","Canceladas"]])+'</div>'+filterPanel("sales-date-filter",hasDates?"Período selecionado":"Filtrar por data",'<div class="form-grid"><label>De<input type="date" data-state="saleStart" value="'+h(state.saleStart)+'"></label><label>Até<input type="date" data-state="saleEnd" value="'+h(state.saleEnd)+'"></label></div><div class="list-actions">'+action("reset-sales-filter","Limpar datas")+'</div>',hasDates)+'<div id="sale-results">'+saleResults()+'</div></section>';
}
let editingSale=null;
let saleClientMode="walkin";
function saleDialog(id="",clientId="",productId=""){
 const s=db.sales.find(s=>s.id===id)||{},products=db.products.filter(p=>validStock(p)&&p.qty>0);
 if(!products.length&&!s.id){dialog("Registrar venda",empty("Nenhum produto com estoque disponível.",db.products.length?action("navigate","Ver estoque","stock","primary"):action("new-product","+ Novo produto","","primary")));return;}
 editingSale=s.id?s:null;
 const selectedClient=s.id?(s.clientId||"__walkin__"):(clientId||"__walkin__");
 saleClientMode=selectedClient==="__walkin__"?"walkin":"existing";
 dialog(id?"Editar venda":"Nova venda",'<form id="sale-form" class="sale-form"><section class="form-section"><div class="section-head"><h3>Produtos</h3><span class="small-text muted">Toque para adicionar</span></div><label>Buscar produto<input id="sale-product-search" type="search" placeholder="Marca, modelo ou sabor" autocomplete="off"></label><div id="sale-product-results" class="sale-product-grid"></div></section>'+
 '<section class="form-section"><div class="section-head"><h3>Seu pedido</h3><span id="sale-item-count" class="muted small-text">0 unidades</span></div><div id="sale-cart-empty" class="sale-cart-empty">Adicione um produto acima para começar.</div><div id="sale-lines" class="line-items"></div></section>'+
 '<section class="form-section"><h3>Cliente</h3><input type="hidden" name="clientId" value="'+h(selectedClient)+'"><div id="sale-client-summary" class="sale-client-summary"></div><details id="sale-client-picker" class="sale-client-picker filter-panel"><summary>Vincular cliente (opcional)</summary><div class="filter-body"><label>Buscar cliente<input id="sale-client-search" type="search" placeholder="Nome ou telefone" autocomplete="off"></label><div id="sale-client-results" class="picker-results"></div><div class="list-actions">'+action("quick-client-sale","+ Novo cliente","","secondary")+action("walkin-sale","Venda avulsa","","secondary")+'</div><div id="sale-new-client" hidden><div class="form-grid">'+labelInput("Nome","newClientName","","text","maxlength=140")+labelInput("Telefone","newClientPhone","","tel","maxlength=35")+'</div><p class="small-text muted">O cadastro será criado junto com a venda.</p></div></div></details></section>'+
 '<section class="form-section"><h3>Pagamento</h3><input type="hidden" name="payment" value="'+h(s.payment||"")+'"><div class="payment-options" id="payment-options"></div></section>'+
 '<details class="filter-panel" '+((id&&s.date!==today()||s.add||s.freight||s.notes)?"open":"")+'><summary>Data, custos adicionais e observações</summary><div class="filter-body form-grid">'+labelInput("Data da venda","date",s.date||today(),"date",'required max="'+today()+'"')+labelInput("Custo adicional total (R$)","add",dec(s.add),"number","required min=0 step=0.01")+labelInput("Frete (custo total, R$)","freight",dec(s.freight),"number","required min=0 step=0.01")+note("notes",s.notes)+'</div></details><div class="sale-checkout"><div class="notice error form-error" role="alert" hidden></div><div id="sale-totals"></div><div class="form-actions"><button type="submit" class="primary">'+(id?"Salvar alterações":"Confirmar venda")+'</button></div></div></form>',(f,form)=>{
 const items=[...form.querySelectorAll(".line-item")].map(r=>({productId:r.querySelector("[name=productId]").value,qty:Number(r.querySelector("[name=qty]").value),price:C.cents(r.querySelector("[name=price]").value)}));
 if(!items.length)throw Error("Adicione ao menos um produto.");
 let source=db,selected=f.get("clientId");
 if(saleClientMode==="new"){
   source=C.addClient(db,{name:f.get("newClientName"),phone:f.get("newClientPhone"),createdAt:today()});
   selected=source.clients[source.clients.length-1].id;
 }
 const next=C.saveSale(source,{...(id?{id}:{}),clientId:selected==="__walkin__"?null:selected,date:f.get("date"),payment:f.get("payment"),notes:f.get("notes"),add:C.cents(f.get("add")),freight:C.cents(f.get("freight")),items});
 const saved=id?next.sales.find(x=>x.id===id):next.sales[next.sales.length-1];
 persist(next,id?"Venda atualizada.":"Venda registrada.");
 saleReceipt(saved,!!id);
 });
 $("#sale-client-search").addEventListener("input",renderSaleClients);
 $("#sale-product-search").addEventListener("input",renderSaleProducts);
 $("#sale-form").addEventListener("input",e=>{const err=$("#sale-form .form-error");if(err)err.hidden=true;saleTotals();if(e.target.name==="qty")renderSaleProducts();if(saleClientMode==="new"&&["newClientName","newClientPhone"].includes(e.target.name))renderSaleClientSummary();});
 $("#sale-form").addEventListener("invalid",e=>{const panel=e.target.closest("details");if(panel)panel.open=true;},true);
 (s.items||[]).forEach(item=>addSaleLine(item));
 if(productId)pickSaleProduct(productId);
 renderSaleProducts();renderSaleClients();renderSaleClientSummary();renderPayment();saleTotals();
}
const saleProductAvailable=id=>{const p=db.products.find(x=>x.id===id);return (p?.qty||0)+(editingSale?.items||[]).filter(i=>i.productId===id).reduce((v,i)=>v+i.qty,0);};
const saleSelectedUnits=(id,except)=>[...$("#sale-lines").querySelectorAll(".line-item")].filter(r=>r!==except&&r.querySelector("[name=productId]").value===id).reduce((v,r)=>v+(Number(r.querySelector("[name=qty]").value)||0),0);
function renderSaleProducts(){
 const el=$("#sale-product-results");if(!el)return;
 const q=$("#sale-product-search").value.trim();
 const matches=db.products.filter(p=>((validStock(p)&&p.qty>0)||(editingSale?.items||[]).some(i=>i.productId===p.id))&&contains(productName(p),q)).sort((a,b)=>productName(a).localeCompare(productName(b),"pt-BR"));
 const shown=matches.slice(0,q?6:3);
 el.innerHTML=shown.map(p=>{const left=saleProductAvailable(p.id)-saleSelectedUnits(p.id);return '<button type="button" class="sale-product-option" data-action="pick-sale-product" data-id="'+h(p.id)+'" '+(left<=0?"disabled":"")+'><span class="list-info"><strong>'+h(p.brand+" "+p.model)+'</strong><span class="list-sub">'+h(p.flavor)+' · '+Math.max(0,left)+' disponíveis</span></span><strong>'+money(p.price)+'</strong><span class="product-add" aria-hidden="true">+</span></button>';}).join("")+(matches.length>shown.length?'<p class="small-text muted">'+(matches.length-shown.length)+' outros produtos — refine a busca.</p>':"")+(matches.length?"":'<p class="small-text muted">Nenhum produto disponível para essa busca.</p>');
}
function addSaleLine(item={},scroll=false){
 const list=$("#sale-lines");if(!list||!item.productId)return;
 const p=db.products.find(p=>p.id===item.productId);if(!p)return;
 const row=document.createElement("div");row.className="line-item";
 row.innerHTML='<input type="hidden" name="productId" value="'+h(item.productId)+'"><div class="cart-title"><div class="list-info"><strong>'+h(item.brand?item.brand+" "+item.model:p.brand+" "+p.model)+'</strong><div class="list-sub">'+h(item.flavor||p.flavor)+'</div></div>'+action("remove-line","×","","secondary","Remover item")+'</div><div class="cart-controls"><div class="qty-control"><span>Quantidade</span><div class="qty-buttons">'+action("qty-minus","−","","qty-step","Diminuir quantidade")+'<input aria-label="Quantidade" name="qty" type="number" value="'+h(item.qty||1)+'" required min="1" step="1">'+action("qty-plus","+","","qty-step","Aumentar quantidade")+'</div></div><div class="sale-price">'+labelInput("Preço un. (R$)","price",dec(item.price??p.price),"number","required min=0 step=0.01")+'</div><span class="cart-subtotal"></span></div>';
 list.append(row);saleTotals();if(scroll)row.scrollIntoView?.({block:"nearest"});
}
function renderSaleClients(){
 const el=$("#sale-client-results");if(!el)return;
 const q=$("#sale-client-search").value.trim();
 const matches=db.clients.filter(c=>contains(c.name+" "+c.phone,q)).sort((a,b)=>a.name.localeCompare(b.name,"pt-BR"));
 el.innerHTML=matches.slice(0,q?8:3).map(c=>action("pick-sale-client",c.name+(c.phone?" · "+c.phone:""),c.id,"picker-option")).join("")+(matches.length?"":'<p class="small-text muted">Nenhum cliente encontrado.</p>')+(matches.length>(q?8:3)?'<p class="small-text muted">Busque pelo nome ou telefone para localizar os demais.</p>':"");
}
function renderSaleClientSummary(){
 const f=$("#sale-form"),el=$("#sale-client-summary");if(!f||!el)return;
 const chosen=db.clients.find(c=>c.id===f.elements.clientId.value);
 if(saleClientMode==="new"){el.innerHTML='<strong>Novo cadastro'+(f.elements.newClientName.value?": "+h(f.elements.newClientName.value):"")+'</strong><span>Será vinculado a esta venda</span>';}
 else if(chosen){el.innerHTML='<strong>'+h(chosen.name)+'</strong><span>'+h(chosen.phone||"Cliente cadastrado")+' · Compra vinculada ao histórico</span>';}
 else el.innerHTML='<strong>Venda avulsa</strong><span>Sem cliente identificado no CRM</span>';
}
function pickSaleClient(id){
 if(!db.clients.some(c=>c.id===id))return;
 const f=$("#sale-form");saleClientMode="existing";f.elements.clientId.value=id;
 $("#sale-new-client").hidden=true;f.elements.newClientName.required=false;
 $("#sale-client-search").value="";$("#sale-client-search").blur?.();$("#sale-client-picker").open=false;
 renderSaleClientSummary();renderSaleClients();
}
function setSaleClientMode(mode){
 const f=$("#sale-form");if(!f)return;saleClientMode=mode;f.elements.clientId.value="__walkin__";
 $("#sale-new-client").hidden=mode!=="new";f.elements.newClientName.required=mode==="new";
 if(mode==="new"){$("#sale-client-picker").open=true;f.elements.newClientName.focus?.({preventScroll:false});}else $("#sale-client-picker").open=false;
 renderSaleClientSummary();
}
function pickSaleProduct(id){
 const err=$("#sale-form .form-error");if(err)err.hidden=true;
 const p=db.products.find(x=>x.id===id);if(!p||(!(validStock(p)&&p.qty>0)&&!(editingSale?.items||[]).some(i=>i.productId===id)))return;
 if(saleSelectedUnits(id)>=saleProductAvailable(id)){toast("Não há mais unidades disponíveis deste produto.",true);return;}
 const rows=[...$("#sale-lines").querySelectorAll(".line-item")];
 const row=rows.find(r=>r.querySelector("[name=productId]").value===id&&Math.round(Number(r.querySelector("[name=price]").value)*100)===p.price);
 if(row)row.querySelector("[name=qty]").value=Number(row.querySelector("[name=qty]").value)+1;
 else addSaleLine({productId:id,qty:1,price:p.price});
 // Keep the search in place for adding multiple variants without repetitive typing.
 saleTotals();renderSaleProducts();
}
function stepSaleQty(button,delta){
 const err=$("#sale-form .form-error");if(err)err.hidden=true;
 const row=button.closest(".line-item"),input=row?.querySelector("[name=qty]");if(!input)return;
 const q=(Number(input.value)||1)+delta,id=row.querySelector("[name=productId]").value;
 if(q<1){row.remove();saleTotals();renderSaleProducts();return;}
 const max=saleProductAvailable(id)-saleSelectedUnits(id,row);
 if(q>max){toast("Estoque disponível: "+Math.max(0,max)+" un. para este item.",true);return;}
 input.value=q;saleTotals();renderSaleProducts();
}
function renderPayment(){
 const el=$("#payment-options"),value=$("#sale-form")?.elements.payment.value;if(!el)return;
 const choices=[["Pix","Pix"],["Dinheiro","Dinheiro"],["Cartão de crédito","Crédito"],["Cartão de débito","Débito"],["Outro","Outro"],["","Não informado"]];
 if(value&&!choices.some(([v])=>v===value))choices.push([value,value]);
 el.innerHTML=choices.map(([v,label])=>'<button type="button" class="payment-chip '+(value===v?"active":"")+'" aria-pressed="'+(value===v)+'" data-action="pick-payment" data-id="'+h(v)+'">'+h(label)+'</button>').join("");
}
function saleTotals(){
 const f=$("#sale-form"),t=$("#sale-totals");if(!f||!t)return;
 let units=0,revenue=0,cost=0;
 const rows=[...f.querySelectorAll(".line-item")];
 rows.forEach(r=>{const pid=r.querySelector("[name=productId]").value,q=Number(r.querySelector("[name=qty]").value)||0,price=Number(r.querySelector("[name=price]").value)||0,p=db.products.find(p=>p.id===pid),old=(editingSale?.items||[]).find(i=>i.productId===pid);if(!pid)return;units+=q;revenue+=Math.round(price*100)*q;cost+=(old?.cost??p?.cost??0)*q;
 const input=r.querySelector("[name=qty]"),max=saleProductAvailable(pid)-saleSelectedUnits(pid,r);
 input.setCustomValidity(q>max?"Quantidade excede o estoque disponível ("+Math.max(0,max)+" un.).":"");
 input.max=String(Math.max(0,max));
 r.querySelector(".cart-subtotal").textContent=money(Math.round(price*100)*q);
 });
 cost+=Math.round((Number(f.elements.add.value)||0)*100)+Math.round((Number(f.elements.freight.value)||0)*100);
 $("#sale-cart-empty").hidden=rows.length>0;$("#sale-item-count").textContent=units+" "+(units===1?"unidade":"unidades");
 t.innerHTML='<div class="sale-total-line"><span>Total · '+units+' un.</span><strong>'+money(revenue)+'</strong></div><span class="small-text muted">Lucro estimado: '+money(revenue-cost)+'</span>';
 f.querySelector('button[type=submit]').disabled=!rows.length;
}
function saleReceipt(s,edited){
 const integrated=s.clientId?"Estoque, histórico do cliente e caixa atualizados.":"Estoque e caixa atualizados. Venda sem cliente associado.";
 dialog(edited?"Venda atualizada":"Venda registrada",'<div class="sale-receipt"><div class="receipt-check" aria-hidden="true">✓</div><h2>'+money(totalSale(s))+'</h2><p>'+totalUnits(s)+' '+(totalUnits(s)===1?"unidade":"unidades")+' · '+h(clientName(s.clientId))+'</p><div class="notice">'+h(integrated)+'</div><div class="list-actions receipt-links">'+action("view-sale","Ver venda",s.id,"secondary small")+(s.clientId?action("view-client","Cliente",s.clientId,"secondary small"):"")+action("navigate","Caixa","finance","secondary small")+'</div><div class="list-actions receipt-actions">'+action("close-dialog","Concluir","","secondary")+action("new-sale","Nova venda","","primary")+'</div></div>');
}

function viewSale(id){
 const s=db.sales.find(s=>s.id===id);if(!s)return;
 dialog("Detalhes da venda",'<div class="stack"><div class="section-head"><div><h2>'+h(clientName(s.clientId))+'</h2><p>'+date(s.date)+' · '+h(s.payment||"Não informado")+'</p></div>'+(s.status==="active"?pill("Confirmada","green"):pill("Cancelada","red"))+'</div>'+compact([["Receita",money(totalSale(s))],["Custo total",money(saleCost(s))],["Lucro",money(totalSale(s)-saleCost(s))]])+(s.clientId?'<div class="list-actions">'+action("view-client","Abrir ficha do cliente",s.clientId)+'</div>':"")+listWrap(s.items.map(i=>'<article class="list-card"><div class="list-top"><div class="list-info"><div class="list-title">'+h(productName(i))+'</div><div class="list-sub">'+h(i.qty)+' un. · '+money(i.price)+' / un.</div></div><div class="list-value">'+money(i.qty*i.price)+'</div></div><div class="list-sub">Custo unitário '+money(i.cost)+'</div></article>').join(""))+'<div class="notice">Adicional: '+money(s.add)+' · Frete: '+money(s.freight)+'</div>'+(s.notes?'<p>'+h(s.notes)+'</p>':"")+'<div class="form-actions">'+(s.status==="active"?action("cancel-sale","Cancelar venda",id,"danger")+action("edit-sale","Editar venda",id,"primary"):action("close-dialog","Fechar"))+'</div></div>');
}
function financeResults(){
 const [start,end]=period(),fin=C.finance(db,start,end);
 const entries=[...fin.sales.filter(s=>contains(clientName(s.clientId)+" "+s.items.map(productName).join(" "),state.financeSearch)).map(s=>({date:s.date,description:"Venda · "+clientName(s.clientId),description2:s.items.map(i=>productName(i)+" × "+i.qty).join(", "),origin:"Venda integrada",in:totalSale(s),out:saleCost(s),actions:action("view-sale","Ver venda",s.id)})),
 ...fin.entries.filter(e=>contains(e.description+" "+e.category,state.financeSearch)).map(e=>({date:e.date,description:e.description,description2:e.category,origin:e.type==="income"?"Outra receita":"Despesa",in:e.type==="income"?e.amount:0,out:e.type==="expense"?e.amount:0,actions:action("edit-entry","Editar",e.id)+action("delete-entry","Excluir",e.id,"danger small")})),
 ...fin.legacyEntries.filter(e=>contains(e.product,state.financeSearch)).map(e=>({date:e.date,description:e.product,description2:"Custo "+money(e.cost)+" · Adicional "+money(e.add)+" · Frete "+money(e.freight),origin:"Legado financeiro",in:e.sale,out:e.cost+e.add+e.freight,actions:action("edit-legacy","Editar",e.id)+action("delete-legacy","Excluir",e.id,"danger small")}))].sort(byDate);
 return '<div class="result-count">'+entries.length+' lançamentos</div>'+(entries.length?listWrap(entries.map(e=>'<article class="list-card finance-card"><div class="list-top"><div class="list-info"><div class="list-title">'+h(e.description)+'</div><div class="list-sub">'+date(e.date)+' · '+h(e.origin)+'</div></div><div class="list-value '+(e.in>=e.out?"positive":"negative")+'">'+money(e.in-e.out)+'</div></div><p class="item-summary">'+h(e.description2)+'</p><div class="list-meta">'+labelValue("Entrada",money(e.in))+labelValue("Custo / saída",money(e.out))+'</div><div class="list-actions">'+e.actions+'</div></article>').join("")):empty("Nenhum lançamento no período."));
}
function finance(){
 const [start,end]=period(),fin=C.finance(db,start,end),annual=C.finance(db,start.slice(0,4)+"-01-01",start.slice(0,4)+"-12-31");
 return '<section class="screen-section"><div class="section-head"><div><h2>Resultado financeiro</h2><p>Vendas, receitas e despesas.</p></div>'+action("new-entry","+ Lançamento","","primary")+'</div><div class="list-actions">'+action("navigate","Histórico de vendas","sales")+'</div><div class="toolbar">'+seg("financeMode",[["month","Mensal"],["year","Anual"]])+(state.financeMode==="month"?'<label>Mês<input type="month" value="'+h(state.financeMonth)+'" data-state="financeMonth"></label>':'<label>Ano<input type="number" min="1900" max="9999" step="1" value="'+h(state.financeYear)+'" data-state="financeYear"></label>')+'</div><div class="list-sub">'+date(start)+' a '+date(end)+'</div><div class="metrics summary-pair">'+metric("Receita de vendas",money(fin.revenue),"Integradas + legadas","positive")+metric("Lucro líquido",money(fin.profit),"Receitas − custos − despesas",fin.profit>=0?"positive":"negative")+'</div>'+compact([["Outras receitas",money(fin.otherIncome)],["Custo das vendas",money(fin.cost)],["Despesas manuais",money(fin.expenses)]])+
 filterPanel("finance-annual","Acumulado anual · "+start.slice(0,4),compact([["Receitas",money(annual.revenue+annual.otherIncome)],["Custos e despesas",money(annual.cost+annual.expenses)],["Lucro",money(annual.profit)]]))+'</section>'+
 '<section class="screen-section"><div class="section-head"><h2>Lançamentos do período</h2></div><div class="toolbar">'+search("financeSearch","Buscar lançamento ou produto")+'</div><div id="finance-results">'+financeResults()+'</div></section>'+
 ((db.financeCatalog||[]).length?filterPanel("finance-legacy-catalog","Catálogo da contabilidade antiga",'<p class="small-text muted">Valores de referência; não representam saldo de estoque.</p>'+listWrap(db.financeCatalog.map(p=>'<article class="list-card"><div class="list-title">'+h(p.name)+'</div><div class="list-meta">'+labelValue("Custo",money(p.cost))+labelValue("Venda",money(p.sale))+labelValue("Adicional",money(p.add))+'</div></article>').join(""))):"");
}
function entryDialog(id=""){
 const e=db.entries.find(e=>e.id===id)||{};
 dialog(id?"Editar lançamento":"Novo lançamento",'<form><div class="form-grid">'+fieldSelect("Tipo","type",[["income","Outra receita"],["expense","Despesa"]],e.type||"expense")+labelInput("Data","date",e.date||today(),"date","required")+labelInput("Descrição","description",e.description||"","text","required maxlength=200")+labelInput("Categoria","category",e.category||"","text","maxlength=100")+labelInput("Valor (R$)","amount",dec(e.amount),"number","required min=0 step=0.01")+note("notes",e.notes)+'</div><div class="notice">Não use este formulário para registrar vendas de produtos: use Vendas para integrar os três módulos.</div><div class="notice error form-error" hidden></div>'+formFooter("Salvar lançamento")+'</form>',f=>finish(C.saveEntry(db,{...(id?{id}:{}),type:f.get("type"),date:f.get("date"),description:f.get("description"),category:f.get("category"),amount:C.cents(f.get("amount")),notes:f.get("notes")}),"Lançamento salvo."));
}
function legacyDialog(id){const e=db.legacyEntries.find(e=>e.id===id);if(!e)return;dialog("Editar lançamento legado",'<form><div class="form-grid">'+labelInput("Produto","product",e.product,"text","required")+labelInput("Data","date",e.date,"date","required")+["cost","sale","add","freight"].map((k,i)=>labelInput(["Custo (R$)","Venda (R$)","Adicional (R$)","Frete (R$)"][i],k,dec(e[k]),"number","required step=0.01")).join("")+'</div><div class="notice">Dados históricos isolados: a correção financeira não altera estoque nem compras de clientes.</div><div class="notice error form-error" hidden></div>'+formFooter()+'</form>',f=>finish(C.saveLegacyEntry(db,{id,product:f.get("product"),date:f.get("date"),cost:C.legacyCents(f.get("cost")),sale:C.legacyCents(f.get("sale")),add:C.legacyCents(f.get("add")),freight:C.legacyCents(f.get("freight"))}),"Lançamento histórico atualizado."));}
function settings(){
 return '<div class="stack"><div class="card"><div class="section-head"><div><h2>Backup geral</h2><p>Proteja os dados antes de importar ou trocar de dispositivo.</p></div></div><div class="mini-stats">'+mini("Clientes",db.clients.length)+mini("Produtos",db.products.length)+mini("Vendas",db.sales.length)+'</div><div class="toolbar">'+action("export","Baixar backup JSON","","primary")+'</div><div class="notice">Os dados são locais e privados neste navegador. O backup inclui cadastros, vendas, produtos, movimentações e lançamentos.</div></div>'+
 '<div class="card"><div class="section-head"><div><h2>Importar dados</h2><p>Importação dos backups originais ou de uma cópia do novo sistema.</p></div></div><form id="import-form"><div class="form-grid">'+fieldSelect("Tipo de backup","kind",[["auto","Detectar automaticamente"],["stock","Estoque original"],["finance","Contabilidade original"],["clients","Clientes / fidelidade original"],["full","Restaurar backup geral"]],"auto")+'<label>Arquivo JSON ou CSV<input name="file" type="file" accept=".json,.csv,application/json,text/csv" required></label></div><div class="notice warn">O sistema conserva o histórico legado sem inventar vendas. A restauração geral substitui os dados atuais após confirmação.</div><button type="submit" class="primary">Importar arquivo</button></form></div>'+
 '<div class="card"><div class="section-head"><div><h2>Sincronização online</h2><p>Configuração opcional do servidor privado deste sistema.</p></div>'+pill(revision===null?"Não conectado":"Revisão "+revision,revision===null?"":"green")+'</div><div class="notice">Disponível quando hospedado com o servidor de sincronização e HTTPS (exceto localhost para teste). A chave fica apenas na memória da sessão.</div><label style="margin-top:13px">Chave do servidor<input id="sync-token" type="password" autocomplete="off" placeholder="Chave de acesso configurada no servidor" value="'+h(syncToken)+'"></label><div class="toolbar" style="margin-top:14px">'+action("sync-get","Verificar / baixar dados")+action("sync-put","Enviar dados locais","","primary")+'<span class="muted small-text" id="sync-msg">'+h(syncMessage)+'</span></div></div>'+
 '<div class="card"><div class="section-head"><div><h2>Instalar como aplicativo</h2><p>Use pelo celular ou computador.</p></div></div><p class="muted small-text">No iPhone, abra o endereço em Safari, toque em Compartilhar e escolha “Adicionar à Tela de Início”. No Android ou computador, abra o menu do navegador e escolha Instalar aplicativo, quando disponível.</p><div class="notice">O aplicativo funciona localmente e pode ser usado offline após o primeiro carregamento. A instalação e a sincronização exigem hospedagem compatível.</div></div></div>';
}
function exportInvalid(){const blob=new Blob([localStorage.getItem(C.KEY)||""],{type:"text/plain"}),a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download="monkey-dados-locais-invalidos.txt";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);}
function exportBackup(d=db,filename="monkey-gestao-backup-"+today()+".json"){
 const blob=new Blob([JSON.stringify(d,null,2)],{type:"application/json"}),a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download=filename;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
}
async function importForm(ev){
 ev.preventDefault();const data=new FormData(ev.target),file=data.get("file"),kind=data.get("kind");
 if(!file||!file.size)return;
 try{const text=await file.text();let raw;try{raw=JSON.parse(text.replace(/^\uFEFF/,""));}catch{raw=text;}
 const full=kind==="full"||raw?.schema===1;
 if(full&&!confirm("Restaurar o backup geral e substituir os dados atuais? Uma cópia dos dados atuais será baixada antes."))return;
 const next=C.importData(db,raw,full?"full":kind);
 if(full){if(startupError)exportInvalid();else exportBackup();}
 persist(next,"Backup importado com sucesso.",full);
 }catch(e){toast(e.message||String(e),true);}
}
async function sync(mode){
 const input=$("#sync-token");
 if(input)syncToken=input.value.trim();
 if(!syncToken){toast("Informe a chave do servidor.",true);return;}
 if(location.protocol!=="https:"&&!["localhost","127.0.0.1","[::1]"].includes(location.hostname)){toast("Sincronização exige HTTPS.",true);return;}
 const msg=$("#sync-msg");if(msg)msg.textContent="Consultando servidor…";
 try{
 const headers={Authorization:"Bearer "+syncToken,"Content-Type":"application/json"};
 if(mode==="get"){
 const response=await fetch("/api/state",{method:"GET",headers,cache:"no-store"});if(!response.ok)throw Error("Servidor recusou acesso (HTTP "+response.status+").");
 const body=await response.json();if(!Number.isInteger(body.revision)||body.revision<0)throw Error("Resposta de sincronização inválida.");
 if(body.data!==null){C.validate(body.data);if(JSON.stringify(body.data)!==JSON.stringify(db)){if(!confirm("O servidor possui dados diferentes. Baixar os dados e substituir a cópia local? Um backup local será baixado antes.")){syncMessage="Download cancelado; as revisões permanecem separadas.";render();return;}exportBackup();persist(body.data,"Dados remotos baixados.");}}
 revision=body.revision;syncMessage=body.data===null?"Servidor vazio. Você pode enviar a primeira cópia.":"Cópia local verificada.";
 }else{
 if(revision===null)throw Error("Verifique o servidor antes de enviar.");
 if(!confirm("Enviar esta cópia local ao servidor privado? A revisão será validada para evitar conflitos."))return;
 const response=await fetch("/api/state",{method:"PUT",headers,body:JSON.stringify({revision,data:db}),cache:"no-store"});
 if(response.status===409){revision=null;throw Error("Conflito: outro dispositivo enviou dados. Verifique e baixe a versão remota antes de tentar novamente. A cópia local foi preservada.");}
 if(!response.ok)throw Error("Não foi possível enviar (HTTP "+response.status+").");
 const body=await response.json();if(!Number.isInteger(body.revision)||body.revision<0)throw Error("Resposta de sincronização inválida.");
 revision=body.revision;syncMessage="Cópia enviada ao servidor.";
 toast(syncMessage);
 }
 }catch(e){syncMessage=e.message||String(e);toast(syncMessage,true)}finally{render();}
}
function more(){
 return '<section class="screen-section"><div class="section-head"><div><h2>Mais recursos</h2><p>Gerencie as outras áreas da loja.</p></div></div><div class="menu-list">'+menuRow("sales","Vendas","Histórico de compras e correções")+menuRow("finance","Caixa","Receitas, custos, despesas e lucro")+menuRow("settings","Ajustes","Backups, importação e sincronização")+'</div></section>';
}
const pages={dashboard,clients,stock:inventory,sales,finance,settings,more};
function render(){
 page=Object.hasOwn(pages,location.hash.slice(1))?location.hash.slice(1):"dashboard";
 const activePage=page==="sales"?"finance":page;
 const item=subpages[page]||nav.find(n=>n[0]===page);
 $("#nav").innerHTML=nav.map(([id,label])=>id==="new-sale"?'<button type="button" class="nav-sale" data-action="new-sale" aria-label="Nova venda">'+icon("plus")+'<span class="nav-label">'+h(label)+'</span></button>':'<a href="#'+id+'" class="'+(activePage===id?"active":"")+'" '+(activePage===id?'aria-current="page"':'')+'>'+icon(id)+'<span class="nav-label">'+h(label)+'</span></a>').join("");
 $("#page-title").textContent=item[1];if($("#crumb"))$("#crumb").textContent=item[2];if($("#current-date"))$("#current-date").textContent=new Date(today()+"T12:00:00").toLocaleDateString("pt-BR",{day:"numeric",month:"long",year:"numeric"});
 $("#view").innerHTML=(startupError?'<div class="notice error" style="margin-bottom:15px">Dados locais inválidos. Importar somente uma cópia válida após guardar os dados anteriores. '+h(startupError)+'</div>':"")+(Object.hasOwn(subpages,page)?'<button class="back-link secondary" type="button" data-action="navigate" data-id="'+(page==="sales"?"finance":"dashboard")+'">‹ Voltar</button>':"")+pages[page]();
 $("#import-form")?.addEventListener("submit",importForm);
}
function navigate(p){close();if(location.hash==="#"+p)render();else location.hash=p;}
function doAction(a,id,button){
 switch(a){
 case "navigate":navigate(id);break;
 case "close-dialog":requestClose();break;
 case "new-client":clientDialog();break;
 case "edit-client":clientDialog(id);break;
 case "view-client":viewClient(id);break;
 case "new-product":productDialog();break;
 case "edit-product":productDialog(id);break;
 case "view-product":viewProduct(id);break;
 case "sell-product":saleDialog("","",id);break;
 case "new-brand":catalogDialog("brand");break;
 case "new-model":catalogDialog("model",id||"");break;
 case "edit-model":{const [b,m]=JSON.parse(decodeURIComponent(id));catalogDialog("model",b,m);break;}
 case "new-variant":{const [brand,model]=JSON.parse(decodeURIComponent(id)),p=(db.catalog?.models||[]).find(m=>m.brand===brand&&m.model===model)||{};productDialog("",{brand,model,cost:p.cost,min:p.min,price:p.price});break;}
 case "stock-plus":stockDialog(id);break;
 case "stock-add":stockDialog(id,"1");break;
 case "stock-subtract":stockDialog(id,"-1");break;
 case "archive-product":if(confirm("Arquivar esta variação zerada? O histórico será mantido."))finish(C.archiveProduct(db,id),"Produto arquivado.");break;
 case "restore-product":if(confirm("Reativar esta variação?"))finish(C.updateProduct(db,id,{archived:false}),"Produto reativado.");break;
 case "new-sale":saleDialog("",id);break;
 case "view-sale":viewSale(id);break;
 case "edit-sale":saleDialog(id);break;
 case "cancel-sale":if(confirm("Cancelar esta venda? O estoque será devolvido e os indicadores serão recalculados."))finish(C.cancelSale(db,id),"Venda cancelada e estoque restaurado.");break;
 case "qty-plus":stepSaleQty(button,1);break;
 case "qty-minus":stepSaleQty(button,-1);break;
 case "quick-client-sale":setSaleClientMode("new");break;
 case "walkin-sale":setSaleClientMode("walkin");break;
 case "pick-payment":if($("#sale-form")){$("#sale-form").elements.payment.value=id;renderPayment();}break;
 case "stock-attention":case "stock-low":case "stock-zero":state.stockTab="inventory";state.stockFilter=a.replace("stock-","");state.stockSearch="";navigate("stock");break;
 case "pick-sale-client":pickSaleClient(id);break;
 case "pick-sale-product":pickSaleProduct(id);break;
 case "remove-line":button.closest(".line-item").remove();saleTotals();renderSaleProducts();break;
 case "reset-sales-filter":state.saleStart=state.saleEnd="";render();break;
 case "new-entry":entryDialog();break;
 case "edit-entry":entryDialog(id);break;
 case "delete-entry":if(confirm("Excluir este lançamento?"))persist(C.deleteEntry(db,id),"Lançamento excluído.");break;
 case "edit-legacy":legacyDialog(id);break;
 case "delete-legacy":if(confirm("Excluir este lançamento antigo?"))persist(C.deleteLegacyEntry(db,id),"Lançamento excluído.");break;
 case "export":if(startupError){exportInvalid();toast("Dados locais originais baixados.");}else{exportBackup();toast("Backup baixado.");}break;
 case "sync-get":sync("get");break;
 case "sync-put":sync("put");break;
 }
}
document.addEventListener("toggle",e=>{const el=e.target,key=el.dataset?.expand;if(!key)return;if(key.startsWith("stock-")&&(state.stockSearch||state.stockFilter!=="all"))return;expanded.set(key,Boolean(el.open));},true);
document.addEventListener("click",e=>{
 const b=e.target.closest("button");if(!b)return;
 if(b.dataset.filter){if(b.dataset.filter==="financeMode"&&b.dataset.value==="year")state.financeYear=state.financeMonth.slice(0,4);state[b.dataset.filter]=b.dataset.value;render();return;}
 if(b.dataset.action){try{doAction(b.dataset.action,b.dataset.id||"",b)}catch(err){toast(err.message||String(err),true);}}
});
document.addEventListener("input",e=>{
 if(e.target.id==="sync-token"){syncToken=e.target.value;revision=null;return;}
 const key=e.target.dataset.state;if(!key||e.target.type!=="search")return;
 state[key]=e.target.value;
 const resultViews={clientSearch:["#client-results",clientResults],stockSearch:["#stock-results",stockResults],saleSearch:["#sale-results",saleResults],financeSearch:["#finance-results",financeResults]};
 const result=resultViews[key];if(result&&$(result[0]))$(result[0]).innerHTML=result[1]();
 else {const pos=e.target.selectionStart;render();const el=document.querySelector('[data-state="'+key+'"]');el?.focus();try{el.setSelectionRange(pos,pos);}catch{}}

});
document.addEventListener("change",e=>{
 const key=e.target.dataset.state;if(!key||e.target.type==="search")return;
 let v=e.target.value;if(key==="financeYear"&&(!/^\d{4}$/.test(v)||Number(v)<1900))return;if(key==="financeMonth"&&!v)return;
 state[key]=v;if(key==="financeMonth")state.financeYear=v.slice(0,4);render();
});
$("#dialog-close").addEventListener("click",requestClose);
$("#dialog").addEventListener("cancel",e=>{e.preventDefault();requestClose();});
window.addEventListener("hashchange",()=>{close();render();window.scrollTo(0,0);});
window.addEventListener("storage",e=>{if(e.key!==C.KEY)return;close();try{db=C.load();startupError="";revision=null;render();toast("Dados atualizados por outra aba.");}catch(err){startupError=err.message;render();}});
window.addEventListener("online",()=>{$("#local-status").textContent="Dados neste dispositivo"});
window.addEventListener("offline",()=>{$("#local-status").textContent="Offline · dados locais"});
if(!navigator.onLine)$("#local-status").textContent="Offline · dados locais";
render();
if("serviceWorker" in navigator && (location.protocol==="https:"||["localhost","127.0.0.1"].includes(location.hostname)))navigator.serviceWorker.register("./sw.js").catch(console.warn);
})();
