const root = document.querySelector("#campori");
const team = root.dataset.mode === "equipe";
const publicPage = "https://juugo10.github.io/Luzeirosdosul/campori/";
const teamPage = "https://luzeiros-do-sul-pontuacao.juugo10.chatgpt.site/campori";
const checklistPage = teamPage + "?aba=checklist";
const defaultTab = team ? "checklist" : "agenda";
const assets = new URL(root.dataset.assets || "./", location.href);
const documentGroup = "consultas/documentos-usados-na-agenda";
const documentsPage = locationFor(location.href,"consultas","") + "#documentos-oficiais";
const statuses = {pendente:"Pendente", andamento:"Em andamento", concluido:"Concluído", dispensado:"Dispensado"};
const fields = {title:"Nome da tarefa", assignee:"Responsável", space:"Espaço", status:"Andamento", dueDate:"Data combinada", dueTime:"Hora combinada", note:"Observações"};
const normalize = value => String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/\b(\d{1,2}):(\d{2})\b/g,"$1h$2");
const regions = {Geral:"Geral do Campori", USB:"União Sul-Brasileira", ASP:"Associação Sul Paranaense", "Luzeiros do Sul":"Luzeiros do Sul"};
const sortPt = (a,b) => a.localeCompare(b,"pt-BR");
const emptyRow = id => ({id, title:"", assignee:"", space:"", status:"pendente", dueDate:"", dueTime:"", note:"", revision:0});
const localDate = date => date ? date.split("-").reverse().join("/") : "";
let catalog, byGroup, official, tabs;
let active = new URL(location.href).searchParams.get("aba") || defaultTab;
let rows = new Map(), viewer = "", loaded = false, fetching = false;
let openItem = null, editor = null, lastTrigger = null, lastView = "";
const expanded = new Map();
const checking = new Map();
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
function readingLink(label, target, cls) {
  const node = link(label,target,cls);
  node.target = "_blank";
  node.rel = "noopener noreferrer";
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
  if (tab) url.searchParams.set("aba",tab);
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
topLinks.append(link("Manuais e boletins",documentsPage));
if (team) topLinks.append(link("Painel do clube","/"));
head.append(brand,topLinks); header.append(head);
const skip = link("Ir para a agenda","#conteudo","ca-skip");
const hero = el("div","ca-hero"), heading = el("div","ca-wrap ca-heading"), intro = el("div"), dates = el("div","ca-date");
intro.append(el("p","ca-kicker","VI Campori Sul-Americano • Barretos, SP"),el("h1","","Agenda do Campori Ômega"),el("p","ca-sub",team ? "Organização da diretoria do Luzeiros do Sul" : "Programação e preparação do Luzeiros do Sul"));
intro.append(el("p","ca-region","Associação Sul Paranaense (ASP) · União Sul-Brasileira (USB) · Horário de Brasília"));
if (!team) intro.append(link("Abrir checklist da diretoria",checklistPage,"ca-button gold ca-checklist-link"));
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
  const filterBox = el("details","ca-filter-box");
  filterBox.append(el("summary","","Filtrar tarefas"),filters);
  toolbar.append(filterBox);
}
const alertBox = el("div","ca-info"); alertBox.setAttribute("role","status");
const notice = el("p","ca-notice"); notice.setAttribute("role","status");
const listHead = el("div","ca-heading-row"), listTitle = el("h2"), count = el("span","ca-meta");
count.setAttribute("aria-live","polite"); listHead.append(listTitle,count);
const checklistHelp = el("p","ca-meta ca-checklist-help","Toque no quadrado para marcar ou desmarcar. A marcação é salva para a equipe. Em Editar, você pode mudar a tarefa e o responsável.");
checklistHelp.hidden = true;
if (team) listHead.append(button("+ Novo item","ca-button primary",() => {
  if (!loaded) { showAlert("Conecte-se ao painel para criar um item.",true); return; }
  const id = "equipe-" + crypto.randomUUID();
  openDetail(customItem(emptyRow(id)),true);
}));
const list = el("div"), footer = el("footer","ca-footer ca-wrap");
footer.append(link("Consultar manuais e boletins oficiais",documentsPage));
if (team) footer.append(document.createTextNode(" · "),link("Site do Luzeiros do Sul",new URL("../",publicPage).href));
const modal = el("dialog","ca-dialog"); modal.setAttribute("aria-labelledby","ca-item-title");
if (team) main.append(nav,listHead,checklistHelp,toolbar,alertBox,notice,list);
else main.append(nav,toolbar,alertBox,notice,listHead,list);
let tabButtons = {};
function customItem(row) {
  return {id:row.id, task:row.id, title:row.title || "Novo item da equipe", group:"equipe", detail:"", track:true, custom:true};
}
function allCustom() { return [...rows.values()].filter(row => row.id.startsWith("equipe-")).map(customItem); }
function rowFor(item) { return rows.get(item.task) || emptyRow(item.task); }
function taskTitle(item) { return (team && rows.get(item.task)?.title) || item.title; }
function slotsFor(item) {
  return (item.schedule || []).map(key => catalog.schedules[key]);
}
function teamTime(row) {
  return [localDate(row.dueDate), row.dueTime].filter(Boolean).join(" às ");
}
function unscheduled(item) {
  if (item.custom) return "Horário a combinar pela equipe";
  return item.track ? "Sem horário publicado para este item" : "Referência sem horário próprio";
}
function sourceLink([code,page]) {
  const doc = catalog.scheduleSources[code];
  const url = new URL(doc.url);
  const label = doc.section || (page ? "p. " + page : "");
  if (doc.pdf && page) url.hash = "page=" + page;
  return readingLink(doc.name + (label ? " · " + label : ""),url.href);
}
function documentRow(item) {
  const doc = catalog.scheduleSources[item.document];
  const row = el("div","ca-documento");
  const title = item.title + (doc.pdf ? " (PDF)" : "");
  row.append(readingLink(title,doc.url,"ca-doc-title"),el("p","",item.detail));
  if (doc.publisher) row.append(readingLink(doc.publisherLabel || "Página da DSA",doc.publisher,"ca-doc-publisher"));
  return row;
}
function scheduleDetails(item) {
  const section = el("section","ca-schedule");
  section.setAttribute("aria-label","Horários do item");
  section.append(el("h3","","Horários do item"));
  const scheduled = slotsFor(item);
  for (const slot of scheduled) {
    const line = el("div","ca-schedule-entry");
    line.append(el("p","ca-scope",slot.label + " · " + slot.scope),
      el("p","ca-time",slot.when), el("p","ca-time-note",slot.note));
    const sources = el("div","ca-time-sources");
    for (const reference of slot.refs) sources.append(sourceLink(reference));
    if (slot.local) sources.append(el("span","ca-local-source","Planejamento da diretoria do Luzeiros"));
    line.append(sources);
    section.append(line);
  }
  const local = team && loaded ? teamTime(rowFor(item)) : "";
  if (!scheduled.length && (!item.custom || !local))
    section.append(el("p","ca-time-note",item.when || unscheduled(item)));
  if (item.duration) section.append(el("p","ca-duration","Duração máxima · " + item.duration));
  if (local) section.append(el("p","ca-team-time","Combinado pela equipe · " + local));
  return section;
}
function remember(row) {
  if ((rows.get(row.id)?.revision ?? 0) <= row.revision) rows.set(row.id,row);
  return rows.get(row.id);
}
function filterItem(item, query) {
  if (active === "consultas" && item.document)
    return !query || normalize([item.title,item.detail,byGroup.get(item.group).name].join(" ")).includes(query);
  const data = team ? rowFor(item) : {};
  if (team && ((statusFilter.value || whoFilter.value || spaceFilter.value) && !item.track)) return false;
  if (team && statusFilter.value && statusFilter.value !== data.status) return false;
  if (team && whoFilter.value && (whoFilter.value === "none" ? !!data.assignee : whoFilter.value !== "val:" + data.assignee)) return false;
  if (team && spaceFilter.value && (spaceFilter.value === "none" ? !!data.space : spaceFilter.value !== "val:" + data.space)) return false;
  if (!query) return true;
  const scheduleText = slotsFor(item).map(s => [s.label,s.when,s.scope,regions[s.scope],s.note].join(" ")).join(" ");
  return normalize([item.title,item.detail,item.when,item.points,item.duration,scheduleText,byGroup.get(item.group)?.name,data.title,data.assignee,data.space,data.note,teamTime(data)].join(" ")).includes(query);
}
function checklistGroups(query) {
  // A task may also feature in the programme or in a point-scoring table.
  // Prefer its own entry and retain a matching alternative when searching.
  const matches = new Map();
  for (const item of catalog.items) {
    if (!item.track || !filterItem(item,query)) continue;
    const existing = matches.get(item.task);
    if (!existing || item.id === item.task ||
        (existing.id !== existing.task && byGroup.get(item.group).tab === "pontos")) matches.set(item.task,item);
  }
  const buckets = new Map();
  buckets.set("equipe",{id:"check/equipe",name:"Itens criados pela equipe",notes:[],items:allCustom().filter(i => filterItem(i,query))});
  for (const tab of Object.keys(catalog.tabs)) {
    for (const group of catalog.groups.filter(g => g.tab === tab)) {
      buckets.set(group.id,{id:"check/" + group.id,name:group.name,notes:[],items:[]});
    }
  }
  for (const item of matches.values()) buckets.get(item.group).items.push(item);
  return [...buckets.values()].filter(g => g.items.length);
}
function visibleGroups() {
  const query = normalize(search.value.trim());
  if (team && active === "checklist") return checklistGroups(query);
  if (team && active === "equipe" && !query) {
    const groups = new Map(), seen = new Set();
    for (const item of [...catalog.items,...allCustom()]) {
      if (!item.track || !rows.has(item.task) || seen.has(item.task) || !filterItem(item,"")) continue;
      seen.add(item.task);
      const name = rowFor(item).space || "Sem espaço";
      if (!groups.has(name)) groups.set(name,[]);
      groups.get(name).push(official.get(item.task) || item);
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

async function writeTeamTask(method, data) {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(),20000);
  try {
    const response = await fetch("/api/campori",{
      method,credentials:"same-origin",signal:controller.signal,
      headers:{"Content-Type":"application/json",Accept:"application/json"},body:JSON.stringify(data)
    });
    if (response.status === 401) throw Error("Sua sessão terminou. Entre no painel novamente.");
    const payload = await response.json();
    if (!payload.row || (!response.ok && response.status !== 409)) throw Error(payload.error || "Não foi possível salvar. Tente novamente.");
    return {row:payload.row, conflict:response.status === 409};
  } catch (error) {
    if (controller.signal.aborted) throw Error("A confirmação demorou. Confira o estado da tarefa antes de tentar novamente.");
    throw error;
  } finally { window.clearTimeout(timer); }
}

function setBoxState(box) {
  const id = box.dataset.checkTask;
  box.checked = checking.has(id) ? checking.get(id) : rows.get(id)?.status === "concluido";
  box.disabled = !loaded || checking.has(id) || Boolean(openItem?.task === id && editor?.saving());
}
function syncBoxes(id) {
  for (const box of root.querySelectorAll("input[data-check-task]")) {
    if (box.dataset.checkTask === id) setBoxState(box);
  }
}
function completionControl(item, withText = false) {
  const wrap = el("label",withText ? "ca-check ca-check-caption" : "ca-check");
  const box = el("input");
  box.type = "checkbox";
  box.dataset.checkTask = item.task;
  box.dataset.checkEntry = item.id;
  box.setAttribute("aria-label","Tarefa concluída: " + taskTitle(item));
  setBoxState(box);
  box.addEventListener("change",() => toggleCompletion(item,box));
  wrap.append(box);
  if (withText) wrap.append(el("span","","Tarefa concluída"));
  return wrap;
}
function checkMessage(task, message) {
  notice.textContent = message;
  const detailMessage = modal.querySelector("[data-check-feedback]");
  if (detailMessage && openItem?.task === task) detailMessage.textContent = message;
}
async function toggleCompletion(item, box) {
  if (!loaded || checking.has(item.task)) { setBoxState(box); return; }
  const checked = box.checked;
  const fromStatus = rowFor(item).status;
  const focusRow = document.activeElement === box && list.contains(box);
  checking.set(item.task,checked);
  syncBoxes(item.task);
  checkMessage(item.task,"Salvando a marcação…");
  try {
    const result = await writeTeamTask("PATCH",{id:item.task,fromStatus,checked});
    const latest = remember(result.row);
    if (openItem?.task === item.task && editor) editor.receiveCheck(latest);
    if (result.conflict || (latest.status === "concluido") !== checked) {
      checkMessage(item.task,"Outra pessoa alterou o andamento. A lista mostra a marcação mais recente.");
    } else {
      checkMessage(item.task,taskTitle(item) + (checked ? " · Concluída." : " · Pendente."));
    }
  } catch (error) {
    checkMessage(item.task,error instanceof SyntaxError ? "Reabra o painel para renovar sua sessão." : error.message);
    void refresh();
  } finally {
    checking.delete(item.task);
    renderList();
    syncBoxes(item.task);
    if (focusRow && !modal.open && document.activeElement === document.body) {
      list.querySelector('input[data-check-entry="' + item.id + '"]')?.focus({preventScroll:true});
    }
  }
}
function itemLink(item) {
  if (item.document) return documentRow(item);
  const data = rowFor(item), node = link("",locationFor(location.href,active,item.id),"ca-row");
  const block = el("span"), title = el("span","ca-row-title",taskTitle(item));
  block.append(title);
  const scheduled = slotsFor(item), local = team && loaded && teamTime(data);
  for (const slot of scheduled) {
    const line = el("span","ca-row-schedule");
    line.append(el("strong","",slot.when),document.createTextNode(" · " + slot.label + " · " + slot.scope));
    block.append(line);
  }
  if (!scheduled.length && (item.when || (item.track && !local)))
    block.append(el("span","ca-row-info",item.when || unscheduled(item)));
  if (item.duration) block.append(el("span","ca-row-info","Duração máxima · " + item.duration));
  if (local) block.append(el("span","ca-row-team","Combinado pela equipe · " + local));
  const meta = [];
  if (team && item.track && loaded) {
    meta.push(data.assignee || "Sem responsável",data.space);
  }
  if (meta.filter(Boolean).length) block.append(el("span","ca-row-info",meta.filter(Boolean).join(" · ")));
  const end = [item.points,team && item.track && loaded ? statuses[data.status] : ""].filter(Boolean).join(" · ");
  const action = el("span","ca-row-end",end || (team && item.track ? "" : "Abrir ›"));
  if (team && item.track) action.append(el("span","ca-edit-link","Editar"));
  node.append(block,action);
  node.addEventListener("click",event => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault(); lastTrigger = node; openDetail(item,true);
  });
  if (!team || !item.track) return node;
  const row = el("div","ca-check-row");
  row.dataset.done = String(data.status === "concluido");
  row.append(completionControl(item),node);
  return row;
}
function renderList() {
  if (!catalog) return;
  const query = search.value.trim(), groups = visibleGroups();
  const view = [active,query,statusFilter.value,whoFilter.value,spaceFilter.value].join("|");
  if (view !== lastView) { expanded.clear(); lastView = view; }
  for (const [key,b] of Object.entries(tabButtons)) b.setAttribute("aria-pressed",String(key === active));
  const checklist = team && active === "checklist";
  checklistHelp.hidden = !checklist;
  listTitle.textContent = checklist ? "Checklist da diretoria" : query ? "Resultados da busca" : tabs[active];
  const total = groups.reduce((n,g) => n + g.items.length,0);
  const completed = items => items.filter(item => rows.get(item.task)?.status === "concluido").length;
  const totalCompleted = groups.reduce((n,g) => n + completed(g.items),0);
  count.textContent = checklist && loaded ? totalCompleted + " de " + total + " concluídos" : total + (total === 1 ? " item" : " itens");
  const nodes = groups.map((g,index) => {
    const group = el("details","ca-group"), summary = el("summary");
    if (g.id === documentGroup) group.id = "documentos-oficiais";
    const groupCount = checklist && loaded ? completed(g.items) + " / " + g.items.length : g.items.length + (g.items.length === 1 ? " item" : " itens");
    summary.append(el("span","",g.name),el("span","ca-count",groupCount));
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
    if (changed) {
      updateFilters(); renderList();
      if (openItem) syncBoxes(openItem.task);
    }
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
  const title = el("h2","",taskTitle(item)); title.id = "ca-item-title";
  heading.append(el("p","ca-where",byGroup.get(item.group)?.name || "Espaços da equipe"),title);
  const close = button("×","ca-close",closeDetail); close.setAttribute("aria-label","Fechar item");
  head.append(heading,close); inner.append(head);
  if (team && item.track && loaded && (!item.custom || rows.has(item.task))) {
    const feedback = el("p","ca-notice"); feedback.dataset.checkFeedback = ""; feedback.setAttribute("role","status");
    inner.append(completionControl(item,true),feedback);
  }
  if (!item.custom && taskTitle(item) !== item.title) inner.append(el("p","ca-meta","Nome original da tarefa · " + item.title));
  if (item.document) inner.append(documentRow(item));
  else inner.append(scheduleDetails(item));
  if (item.points) inner.append(el("p","ca-details-meta",item.points));
  if (item.detail && !item.document) inner.append(el("p","ca-detail",item.detail));
  const sources = el("div","ca-detail-links");
  const shown = new Set(slotsFor(item).flatMap(slot => slot.refs.map(([code,page]) => code + "/" + page)));
  const extra = [...(item.refs || []), ...(byGroup.get(item.group)?.refs || [])];
  for (const [code,page] of extra) {
    const key = code + "/" + page;
    if (!shown.has(key)) sources.append(sourceLink([code,page]));
    shown.add(key);
  }
  if (item.url) {
    const title = item.url.includes("adventistas.org/pt/desbravadores/classes/") ? "Consultar o cartão oficial da classe" : "Abrir o formulário indicado";
    sources.append(readingLink(title,item.url));
  }
  if (item.task === "inspecao-08") sources.append(link("Abrir o quadro das seis classes",locationFor(location.href,"nos","")));
  if (item.id.startsWith("nos-") && item.group.endsWith("quadro-de-nos-por-classe")) sources.append(link("Ver item 8 da inspeção · 5 pontos",locationFor(location.href,"pontos","inspecao-08")));
  sources.append(readingLink("Manuais e boletins oficiais",documentsPage));
  inner.append(sources);
  if (item.track && !team) inner.append(link("Marcar ou editar no checklist",locationFor(teamPage,"checklist",item.id),"ca-button primary"));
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
  form.append(el("h3","",item.custom && !base.revision ? "Criar tarefa" : "Editar tarefa"),grid);
  grid.append(make("title","text",140,"ca-full"));
  inputs.title.required = Boolean(item.custom);
  if (!item.custom) { inputs.title.value = base.title || item.title; inputs.title.placeholder = item.title; }
  const person = make("assignee","text",100,"ca-full");
  if (viewer) person.append(button("Atribuir a mim","ca-mini",() => { inputs.assignee.value = viewer; inputs.assignee.focus(); }));
  grid.append(person,make("space","text",80,"ca-extra-wide"),make("status","select",0,"ca-extra-wide"),make("dueDate","date"),make("dueTime","time"),make("note","textarea",2000,"ca-full"));
  inputs.space.placeholder = "Ex.: Cozinha ou Inspeção";
  const foot = el("div","ca-actions"), save = el("button","ca-button primary","Salvar alterações"); save.type = "submit";
  const stamp = el("small","ca-meta");
  const setStamp = row => { stamp.textContent = row.updatedBy ? "Atualizado por " + row.updatedBy + " · " + new Date(row.updatedAt).toLocaleString("pt-BR",{timeZone:"America/Sao_Paulo"}) : ""; };
  setStamp(base); foot.append(stamp,save); form.append(foot,feedback);
  const draft = () => {
    const values = Object.fromEntries(Object.entries(inputs).map(([k,input]) => [k,input.value.trim()]));
    if (!item.custom && values.title === item.title) values.title = "";
    return values;
  };
  const adopt = (latest, acceptStatus = false) => {
    const changes = draft(), conflicts = [];
    for (const [k,input] of Object.entries(inputs)) {
      if (changes[k] === base[k] || (k === "status" && acceptStatus)) {
        input.value = k === "title" && !item.custom && !latest.title ? item.title : latest[k];
      } else if (latest[k] !== base[k] && changes[k] !== latest[k]) {
        conflicts.push(fields[k] + " na equipe: " + (k === "status" ? statuses[latest[k]] : latest[k] || "em branco"));
      }
    }
    base = latest; setStamp(latest);
    return conflicts;
  };
  editor = {
    dirty:() => Object.entries(draft()).some(([k,v]) => v !== base[k]) || save.disabled,
    saving:() => save.disabled,
    revision:() => base.revision,
    receiveCheck(latest) {
      const conflicts = adopt(latest,true);
      if (conflicts.length) feedback.textContent = ["Confira as alterações da equipe antes de salvar.",...conflicts].join("\n");
    }
  };
  form.addEventListener("submit",async event => {
    event.preventDefault(); if (save.disabled || !form.reportValidity()) return;
    if (checking.has(item.task)) { feedback.textContent = "Aguarde a confirmação da marcação."; return; }
    const changes = draft();
    const body = {...emptyRow(item.task),...changes,revision:base.revision,editTitle:changes.title !== base.title};
    save.disabled = true; syncBoxes(item.task); feedback.textContent = "Salvando…";
    try {
      const result = await writeTeamTask("POST",body);
      const row = remember(result.row);
      if (result.conflict) {
        const conflicts = adopt(row);
        updateFilters(); renderList();
        feedback.textContent = ["Outra pessoa atualizou este item. Confira os campos e salve novamente.",...conflicts].join("\n");
        return;
      }
      updateFilters(); renderList();
      notice.textContent = "Alterações salvas e disponíveis para a equipe.";
      if (openItem?.id === item.id) {
        openDetail(item.custom ? customItem(row) : item);
        const success = el("p","ca-notice","Alterações salvas e disponíveis para a equipe."); success.setAttribute("role","status");
        success.append(document.createTextNode(" "),link("Voltar ao checklist",locationFor(location.href,"checklist","")));
        modal.querySelector("form").append(success);
      }
    } catch (error) { feedback.textContent = (error instanceof SyntaxError ? "Sua sessão precisa ser renovada." : error.message) + " Os campos continuam disponíveis aqui."; }
    finally { save.disabled = false; syncBoxes(item.task); }
  });
  return form;
}
function followURL() {
  if (!catalog) return;
  const url = new URL(location.href), wanted = url.searchParams.get("item");
  const tab = url.searchParams.get("aba");
  active = Object.prototype.hasOwnProperty.call(tabs,tab) ? tab : defaultTab;
  renderList();
  if (!wanted) { if (modal.open) closeDetail(); return; }
  const item = official.get(wanted) || (team && rows.has(wanted) && wanted.startsWith("equipe-") ? customItem(rows.get(wanted)) : null);
  if (item) openDetail(item);
  else if (!team || loaded) { if (modal.open) closeDetail(); showAlert("Este item não foi encontrado. Use a busca para localizá-lo."); }
}
async function start() {
  try {
    const embedded = document.getElementById("campori-catalogo");
    catalog = embedded ? JSON.parse(embedded.textContent) : await readAgendaJSON(new URL("catalogo.json?v=20261218-fontes",assets));
    byGroup = new Map(catalog.groups.map(g => [g.id,g])); official = new Map(catalog.items.map(i => [i.id,i]));
    tabs = team ? {checklist:"Checklist",...catalog.tabs,equipe:"Espaços da equipe"} : catalog.tabs;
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
    feedback.replaceChildren(document.createTextNode("Não foi possível abrir a versão interativa. "),link("Consultar manuais e boletins",documentsPage),button("Tentar novamente","ca-mini",() => location.reload()));
  }
}
start();
