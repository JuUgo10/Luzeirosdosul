const root = document.querySelector("#campori");
const team = root.dataset.mode === "equipe";
const publicPage = "https://juugo10.github.io/Luzeirosdosul/campori/";
const teamPage = "https://luzeiros-do-sul-pontuacao.juugo10.chatgpt.site/campori";
const assets = new URL(root.dataset.assets || "./", location.href);
const pdf = new URL("agenda-impressao.pdf",assets).href;
const statuses = {pendente:"Pendente", andamento:"Em andamento", concluido:"Concluído", dispensado:"Dispensado"};
const fields = {title:"Título", assignee:"Responsável", space:"Espaço", status:"Andamento", dueDate:"Data combinada", dueTime:"Hora combinada", note:"Observações"};
const normalize = value => String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
const sortPt = (a,b) => a.localeCompare(b,"pt-BR");
const emptyRow = id => ({id, title:"", assignee:"", space:"", status:"pendente", dueDate:"", dueTime:"", note:"", revision:0});
const localDate = date => date ? date.split("-").reverse().join("/") : "";
let catalog, byGroup, official, tabs;
let active = new URL(location.href).searchParams.get("aba") || "agenda";
let rows = new Map(), viewer = "", loaded = false, fetching = false;
let openItem = null, editor = null, lastTrigger = null, lastView = "";
const expanded = new Map();
function el(tag, cls, value) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (value !== undefined) node.textContent = value;
  return node;
}
function link(label, target, cls) {
  const node = el("a",cls,label);
  node.href = target;
  return node;
}
function button(label, cls, act) {
  const node = el("button",cls,label);
  node.type = "button";
  node.addEventListener("click",act);
  return node;
}
function locationFor(base, tab, id) {
  const url = new URL(base,location.href);
  url.search = "";
  url.hash = "";
  if (tab && tab !== "agenda") url.searchParams.set("aba",tab);
  if (id) url.searchParams.set("item",id);
  return url.href;
}
function updateURL(id = "", push = false) {
  const next = locationFor(location.href,active,id);
  if (location.href !== next) history[push ? "pushState" : "replaceState"]({camporiEntry:Boolean(id)}, "", next);
}
function label(text, input, cls = "") {
  const wrap = el("label","ca-control " + cls);
  wrap.append(el("span","",text),input);
  return wrap;
}
function select(options) {
  const node = el("select");
  fill(node,options);
  return node;
}
function fill(node, options) {
  const before = node.value;
  node.replaceChildren(...options.map(([value,name]) => new Option(name,value)));
  if (options.some(([value]) => value === before)) node.value = before;
}
function showAlert(text, retry) {
  alertBox.replaceChildren();
  if (text) alertBox.append(document.createTextNode(text));
  if (retry) alertBox.append(button("Tentar novamente","ca-mini",refresh));
}

async function readAgendaJSON(url, options = {}) {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 15000);
  try {
    const response = await fetch(url, {...options, signal:controller.signal});
    if (response.status === 401) throw Error("Sua sessão terminou. Entre no painel novamente.");
    if (!response.ok) throw Error("Não foi possível carregar os dados da agenda.");
    return await response.json();
  } catch (error) {
    if (controller.signal.aborted) throw Error("A conexão demorou para responder.");
    throw error;
  } finally {
    window.clearTimeout(timer);
  }
}

const header = el("header","ca-header"), head = el("div","ca-wrap ca-head-inner");
const brand = link("",team ? "/" : "../","ca-brand");
const mark = el("img");
mark.src = team ? "/clube.png" : "../assets/favicon.svg"; mark.alt = "";
brand.append(mark,document.createTextNode("Luzeiros do Sul"));
const topLinks = el("nav","ca-toplinks");
topLinks.setAttribute("aria-label","Links do clube");
topLinks.append(link("Agenda em PDF",pdf),link(team ? "Painel do clube" : "Área da diretoria",team ? "/" : teamPage));
head.append(brand,topLinks); header.append(head);
const skip = link("Ir para a agenda","#conteudo","ca-skip");
const hero = el("div","ca-hero"), heading = el("div","ca-wrap ca-heading"), intro = el("div"), dates = el("div","ca-date");
intro.append(el("p","ca-kicker","VI Campori Sul-Americano • Barretos, SP"),el("h1","","Agenda do Campori Ômega"),el("p","ca-sub",team ? "Organização da diretoria do Luzeiros do Sul" : "Programação e preparação do Luzeiros do Sul"));
dates.append(el("b","","12–17"),el("span","","janeiro de 2027")); heading.append(intro,dates); hero.append(heading);
const main = el("main","ca-main ca-wrap"); main.id = "conteudo"; main.tabIndex = -1;
const nav = el("nav","ca-tabs"); nav.setAttribute("aria-label","Seções da agenda");
const toolbar = el("div","ca-toolbar"), search = el("input");
search.type = "search"; search.placeholder = "Ex.: fanfarra, nós, inspeção"; search.autocomplete = "off";
toolbar.append(label("Buscar em toda a agenda",search,"ca-search"));
const statusFilter = select([["","Todos"],...Object.entries(statuses)]);
const whoFilter = select([["","Todos"]]), spaceFilter = select([["","Todos"]]);
if (team) {
  const filters = el("div","ca-filters");
  filters.append(label("Andamento",statusFilter),label("Responsável",whoFilter),label("Espaço",spaceFilter));
  toolbar.append(filters);
}
const alertBox = el("div","ca-info"); alertBox.setAttribute("role","status");
const notice = el("p","ca-notice"); notice.setAttribute("role","status");
const listHead = el("div","ca-heading-row"), listTitle = el("h2"), count = el("span","ca-meta");
count.setAttribute("aria-live","polite"); listHead.append(listTitle,count);
if (team) listHead.append(button("+ Novo item","ca-button primary",() => {
  if (!loaded) { showAlert("Conecte-se ao painel para criar um item.",true); return; }
  const id = "equipe-" + crypto.randomUUID();
  openDetail(customItem(emptyRow(id)),true);
}));
const list = el("div"), footer = el("footer","ca-footer ca-wrap");
footer.append(link("Abrir a agenda completa em PDF",pdf));
if (team) footer.append(document.createTextNode(" · "),link("Site do Luzeiros do Sul",new URL("../",publicPage).href));
const modal = el("dialog","ca-dialog"); modal.setAttribute("aria-labelledby","ca-item-title");
main.append(nav,toolbar,alertBox,notice,listHead,list);
let tabButtons = {};
function customItem(row) {
  return {id:row.id, task:row.id, title:row.title || "Novo item da equipe", group:"equipe", detail:"", track:true, custom:true};
}
function allCustom() { return [...rows.values()].filter(row => row.id.startsWith("equipe-")).map(customItem); }
function rowFor(item) { return rows.get(item.task) || emptyRow(item.task); }
function filterItem(item, query) {
  const data = team ? rowFor(item) : {};
  if (team && ((statusFilter.value || whoFilter.value || spaceFilter.value) && !item.track)) return false;
  if (team && statusFilter.value && statusFilter.value !== data.status) return false;
  if (team && whoFilter.value && (whoFilter.value === "none" ? !!data.assignee : whoFilter.value !== "val:" + data.assignee)) return false;
  if (team && spaceFilter.value && (spaceFilter.value === "none" ? !!data.space : spaceFilter.value !== "val:" + data.space)) return false;
  if (!query) return true;
  return normalize([item.title,item.detail,item.when,item.points,byGroup.get(item.group)?.name,data.title,data.assignee,data.space,data.note].join(" ")).includes(query);
}
function visibleGroups() {
  const query = normalize(search.value.trim());
  if (team && active === "equipe" && !query) {
    const groups = new Map(), seen = new Set();
    for (const item of [...catalog.items,...allCustom()]) {
      if (!item.track || !rows.has(item.task) || seen.has(item.task) || !filterItem(item,"")) continue;
      seen.add(item.task);
      const name = rowFor(item).space || "Sem espaço";
      if (!groups.has(name)) groups.set(name,[]);
      groups.get(name).push(item);
    }
    return [...groups].sort(([a],[b]) => sortPt(a,b)).map(([name,items]) => ({id:"equipe/" + name,name,items,notes:[]}));
  }
  const selected = catalog.groups.filter(g => query || active === g.tab);
  const buckets = new Map(selected.map(group => [group.id,{...group,items:[]}]));
  if (team && query) buckets.set("equipe",{id:"equipe",name:"Itens criados pela equipe",notes:[],items:[]});
  for (const item of [...catalog.items,...(team && query ? allCustom() : [])]) {
    if (buckets.has(item.group) && filterItem(item,query)) buckets.get(item.group).items.push(item);
  }
  return [...buckets.values()].filter(g => g.items.length);
}
function itemLink(item) {
  const data = rowFor(item), node = link("",locationFor(location.href,active,item.id),"ca-row");
  const block = el("span"), title = el("span","ca-row-title",item.title);
  block.append(title);
  const meta = [item.when];
  if (team && item.track && loaded) {
    meta.push(data.assignee || "Sem responsável",data.space);
    if (data.dueDate || data.dueTime) meta.push("Combinado: " + [localDate(data.dueDate),data.dueTime].filter(Boolean).join(" às "));
  }
  if (meta.filter(Boolean).length) block.append(el("span","ca-row-info",meta.filter(Boolean).join(" · ")));
  const end = [item.points,team && item.track && loaded ? statuses[data.status] : ""].filter(Boolean).join(" · ");
  node.append(block,el("span","ca-row-end",end || "Abrir ›"));
  node.addEventListener("click",event => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault(); lastTrigger = node; openDetail(item,true);
  });
  return node;
}
function renderList() {
  if (!catalog) return;
  const query = search.value.trim(), groups = visibleGroups();
  const view = [active,query,statusFilter.value,whoFilter.value,spaceFilter.value].join("|");
  if (view !== lastView) { expanded.clear(); lastView = view; }
  for (const [key,b] of Object.entries(tabButtons)) b.setAttribute("aria-pressed",String(key === active));
  listTitle.textContent = query ? "Resultados da busca" : tabs[active];
  const total = groups.reduce((n,g) => n + g.items.length,0);
  count.textContent = total + (total === 1 ? " item" : " itens");
  const nodes = groups.map((g,index) => {
    const group = el("details","ca-group"), summary = el("summary");
    summary.append(el("span","",g.name),el("span","ca-count",g.items.length + (g.items.length === 1 ? " item" : " itens")));
    group.open = expanded.has(g.id) ? expanded.get(g.id) : Boolean(query || index === 0 || active === "equipe");
    group.addEventListener("toggle",() => { if (group.isConnected && view === lastView) expanded.set(g.id,group.open); });
    group.append(summary,...g.items.map(itemLink));
    if (g.notes.length) { const notes = el("div","ca-notes"); g.notes.forEach(n => notes.append(el("p","",n))); group.append(notes); }
    return group;
  });
  if (!nodes.length) nodes.push(el("p","ca-empty",active === "equipe" && !query && !statusFilter.value && !whoFilter.value && !spaceFilter.value
    ? "Abra um item da agenda e preencha o espaço, como Cozinha ou Inspeção. Você também pode criar um item em “+ Novo item”."
    : "Nenhum item encontrado. Tente outra palavra ou ajuste os filtros."));
  list.replaceChildren(...nodes);
}
function updateFilters() {
  for (const [key,selector,empty] of [["assignee",whoFilter,"Sem responsável"],["space",spaceFilter,"Sem espaço"]]) {
    const values = [...new Set([...rows.values()].map(row => row[key]).filter(Boolean))].sort(sortPt);
    fill(selector,[["","Todos"],["none",empty],...values.map(v => ["val:" + v,v])]);
  }
}
async function refresh() {
  if (!team || fetching || !catalog) return;
  fetching = true;
  try {
    const payload = await readAgendaJSON("/api/campori",{cache:"no-store",headers:{Accept:"application/json"}});
    if (!Array.isArray(payload.rows)) throw Error("Não foi possível ler a agenda da equipe.");
    const first = !loaded; let changed = first;
    for (const row of payload.rows) {
      if ((rows.get(row.id)?.revision ?? -1) < row.revision) { rows.set(row.id,row); changed = true; }
    }
    viewer = payload.viewer; loaded = true; showAlert("");
    if (changed) { updateFilters(); renderList(); }
    if (first) { if (openItem && !editor) openDetail(openItem); else if (!openItem) followURL(); }
    else if (openItem && editor && !editor.dirty() && (rows.get(openItem.task)?.revision ?? 0) > editor.revision()) openDetail(openItem);
  } catch (error) { showAlert(error instanceof SyntaxError ? "Sua sessão precisa ser renovada. Reabra o painel." : error.message,true); }
  finally { fetching = false; }
}
function closeDetail() {
  if (modal.open) modal.close();
  openItem = null; editor = null; updateURL();
  if (lastTrigger?.isConnected) lastTrigger.focus();
}
modal.addEventListener("cancel",event => { event.preventDefault(); closeDetail(); });
modal.addEventListener("click",event => { if (event.target === modal) closeDetail(); });
function openDetail(item,push = false) {
  openItem = item; editor = null;
  if (item.custom && rows.has(item.task)) item = customItem(rowFor(item));
  const inner = el("div","ca-dialog-inner"), head = el("div","ca-dialog-head"), heading = el("div");
  const title = el("h2","",item.title); title.id = "ca-item-title";
  heading.append(el("p","ca-where",byGroup.get(item.group)?.name || "Espaços da equipe"),title);
  const close = button("×","ca-close",closeDetail); close.setAttribute("aria-label","Fechar item");
  head.append(heading,close); inner.append(head);
  if (item.when || item.points) inner.append(el("p","ca-details-meta",[item.when,item.points].filter(Boolean).join(" · ")));
  if (item.detail) inner.append(el("p","ca-detail",item.detail));
  const sources = el("div","ca-detail-links");
  if (item.page) sources.append(link("Ver página " + item.page + " da agenda",pdf + "#page=" + item.page));
  if (item.url && /^https:\/\//i.test(item.url)) sources.append(link("Abrir fonte",item.url));
  if (item.task === "inspecao-08") sources.append(link("Abrir o quadro das seis classes",locationFor(location.href,"nos","")));
  if (item.id.startsWith("nos-") && item.group.endsWith("quadro-de-nos-por-classe")) sources.append(link("Ver item 8 da inspeção · 5 pontos",locationFor(location.href,"pontos","inspecao-08")));
  inner.append(sources);
  if (item.track && !team) inner.append(link("Definir responsável",locationFor(teamPage,active,item.id),"ca-button primary"));
  if (item.track && team && loaded) inner.append(buildEditor(item));
  if (item.track && team && !loaded) inner.append(el("p","ca-info","Aguardando conexão com a área da diretoria."),button("Sincronizar","ca-mini",refresh));
  modal.replaceChildren(inner); if (!modal.open) modal.showModal();
  updateURL(item.id,push);
}
function buildEditor(item) {
  let base = {...rowFor(item)};
  const form = el("form","ca-edit"), grid = el("div","ca-grid"), inputs = {};
  const feedback = el("p","ca-message"); feedback.setAttribute("role","status");
  const make = (key,type,max,cls) => {
    const input = key === "status" ? select(Object.entries(statuses)) : el(type === "textarea" ? "textarea" : "input");
    if (input.tagName === "INPUT") input.type = type;
    if (max) input.maxLength = max;
    input.name = key; input.value = base[key]; inputs[key] = input;
    const field = label(fields[key],input,cls);
    if (key === "assignee" || key === "space") {
      const options = new Set([...rows.values()].map(row => row[key]).filter(Boolean));
      if (key === "assignee" && viewer) options.add(viewer);
      const values = el("datalist"); values.id = "ca-options-" + key;
      [...options].sort(sortPt).forEach(v => values.append(new Option(v,v))); input.setAttribute("list",values.id); field.append(values);
    }
    return field;
  };
  form.append(el("h3","","Organização da equipe"),grid);
  if (item.custom) { grid.append(make("title","text",140,"ca-full")); inputs.title.required = true; }
  const person = make("assignee","text",100,"ca-full");
  if (viewer) person.append(button("Atribuir a mim","ca-mini",() => { inputs.assignee.value = viewer; inputs.assignee.focus(); }));
  grid.append(person,make("space","text",80,"ca-extra-wide"),make("status","select",0,"ca-extra-wide"),make("dueDate","date"),make("dueTime","time"),make("note","textarea",2000,"ca-full"));
  inputs.space.placeholder = "Ex.: Cozinha ou Inspeção";
  const foot = el("div","ca-actions"), save = el("button","ca-button primary","Salvar alterações"); save.type = "submit";
  const stamp = el("small","ca-meta");
  const setStamp = row => { stamp.textContent = row.updatedBy ? "Atualizado por " + row.updatedBy + " · " + new Date(row.updatedAt).toLocaleString("pt-BR",{timeZone:"America/Sao_Paulo"}) : ""; };
  setStamp(base); foot.append(stamp,save); form.append(foot,feedback);
  const draft = () => Object.fromEntries(Object.entries(inputs).map(([k,input]) => [k,input.value.trim()]));
  editor = {dirty:() => Object.entries(draft()).some(([k,v]) => v !== base[k]) || save.disabled, revision:() => base.revision};
  form.addEventListener("submit",async event => {
    event.preventDefault(); if (save.disabled || !form.reportValidity()) return;
    const changes = draft();
    const body = {...emptyRow(item.task),...changes,revision:base.revision};
    save.disabled = true; feedback.textContent = "Salvando…";
    try {
      const response = await fetch("/api/campori",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json",Accept:"application/json"},body:JSON.stringify(body)});
      const payload = await response.json();
      if (response.status === 409 && payload.row) {
        const latest = payload.row, conflicts = [];
        for (const [k,input] of Object.entries(inputs)) {
          if (changes[k] === base[k]) input.value = latest[k];
          else if (latest[k] !== base[k] && changes[k] !== latest[k]) conflicts.push(fields[k] + " na equipe: " + (k === "status" ? statuses[latest[k]] : latest[k] || "em branco"));
        }
        base = latest; if ((rows.get(item.task)?.revision ?? 0) <= latest.revision) rows.set(item.task,latest);
        setStamp(latest); updateFilters(); renderList();
        feedback.textContent = ["Outra pessoa atualizou este item. Confira os campos e salve novamente.",...conflicts].join("\n");
        return;
      }
      if (!response.ok || !payload.row) throw Error(payload.error || "Não foi possível salvar as alterações.");
      const row = payload.row; if ((rows.get(row.id)?.revision ?? 0) <= row.revision) rows.set(row.id,row);
      updateFilters(); renderList();
      notice.textContent = "Alterações salvas e disponíveis para a equipe.";
      if (openItem?.id === item.id) {
        openDetail(item.custom ? customItem(row) : item);
        const success = el("p","ca-notice","Alterações salvas e disponíveis para a equipe."); success.setAttribute("role","status");
        success.append(document.createTextNode(" "),link("Ver espaços da equipe",locationFor(location.href,"equipe","")));
        modal.querySelector("form").append(success);
      }
    } catch (error) { feedback.textContent = (error instanceof SyntaxError ? "Sua sessão precisa ser renovada." : error.message) + " Os campos continuam disponíveis aqui."; }
    finally { save.disabled = false; }
  });
  return form;
}
function followURL() {
  if (!catalog) return;
  const url = new URL(location.href), wanted = url.searchParams.get("item");
  const tab = url.searchParams.get("aba");
  active = Object.prototype.hasOwnProperty.call(tabs,tab) ? tab : "agenda";
  renderList();
  if (!wanted) { if (modal.open) closeDetail(); return; }
  const item = official.get(wanted) || (team && rows.has(wanted) && wanted.startsWith("equipe-") ? customItem(rows.get(wanted)) : null);
  if (item) openDetail(item);
  else if (!team || loaded) { if (modal.open) closeDetail(); showAlert("Este item não foi encontrado. Use a busca para localizá-lo."); }
}
async function start() {
  try {
    const embedded = document.getElementById("campori-catalogo");
    catalog = embedded ? JSON.parse(embedded.textContent) : await readAgendaJSON(new URL("catalogo.json",assets));
    byGroup = new Map(catalog.groups.map(g => [g.id,g])); official = new Map(catalog.items.map(i => [i.id,i]));
    tabs = {...catalog.tabs,...(team ? {equipe:"Espaços da equipe"} : {})};
    for (const [key,name] of Object.entries(tabs)) {
      const b = button(name,"ca-tab",() => {
        active = key; search.value = ""; if (modal.open) closeDetail();
        updateURL("",true); renderList();
      });
      tabButtons[key] = b; nav.append(b);
    }
    search.addEventListener("input",renderList);
    [statusFilter,whoFilter,spaceFilter].forEach(s => s.addEventListener("change",renderList));
    window.addEventListener("popstate",followURL);
    root.replaceChildren(skip,header,hero,main,footer,modal);
    followURL();
    if (team) {
      showAlert("Carregando as atualizações da equipe…"); await refresh();
      window.addEventListener("focus",refresh);
      document.addEventListener("visibilitychange",() => { if (!document.hidden) refresh(); });
      window.setInterval(() => { if (!document.hidden) refresh(); },15000);
    }
  } catch {
    const feedback = root.querySelector("[data-agenda-status]") || alertBox;
    feedback.replaceChildren(document.createTextNode("Não foi possível abrir a versão interativa. "),link("Abrir a agenda em PDF",pdf),button("Tentar novamente","ca-mini",() => location.reload()));
  }
}
start();
