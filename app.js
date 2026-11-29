"use strict";

const views = {
  overview: "工作总览", ledger: "事项台账", deadlines: "期限提醒",
  rules: "监管规则", fields: "字段建议"
};
const categories = [
  "经营合同", "投资与资产交易", "关联交易", "担保与财务资助",
  "诉讼与仲裁", "经营及环境安全风险", "公司治理", "股权与控制权",
  "募集资金与资本运作", "其他重大事项"
];
const stages = {
  review: "待研判", approval: "待审议", waiting: "待披露",
  disclosed: "已披露·跟踪中", closed: "已归档"
};
const stageStyle = {review:"review", approval:"review", waiting:"wait", disclosed:"live", closed:"closed"};
const quickFilters = {all:"全部", open:"办理中", soon:"7日内到期", late:"已逾期", closed:"已归档"};
const storageKey = "jinhua-920015-demo-v1";
const zone = "Asia/Shanghai";
const clock = new Intl.DateTimeFormat("en-CA", {
  timeZone:zone, year:"numeric", month:"2-digit", day:"2-digit",
  hour:"2-digit", minute:"2-digit", hourCycle:"h23"
});
const $ = selector => document.querySelector(selector);
const esc = value => String(value ?? "").replace(/[&<>"']/g, char => ({
  "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;"
})[char]);
const icon = name => '<svg class="icon" aria-hidden="true"><use href="#i-' + name + '"/></svg>';
const stamp = () => {
  const parts = Object.fromEntries(clock.formatToParts().map(part => [part.type, part.value]));
  return parts.year + "-" + parts.month + "-" + parts.day + "T" + parts.hour + ":" + parts.minute;
};
const dateAt = (offset, time = "17:00") => {
  const today = new Date(stamp().slice(0,10) + "T00:00:00Z");
  today.setUTCDate(today.getUTCDate() + offset);
  return today.toISOString().slice(0,10) + "T" + time;
};
const showTime = value => value ? esc(value.replace("T"," ")) : "—";

function exampleRecords() {
  const year = stamp().slice(0,4);
  const fixtures = [
    ["年度原料采购框架协议", "经营合同", "采购部", "采购联络员", "review", 0, "补充合同金额及近一期经审计指标", "上市规则 §8.3.10"],
    ["新增生产线设备采购", "投资与资产交易", "项目管理部", "项目联络员", "approval", 1, "确认交易口径及合并累计情况", "上市规则 §7.1"],
    ["日常关联交易预计额度调整", "关联交易", "财务部", "财务联络员", "waiting", 3, "核对独立董事专门会议意见及公告稿", "上市规则 §7.2"],
    ["子公司银行授信担保", "担保与财务资助", "财务部", "资金联络员", "approval", 5, "补齐被担保方财务指标及担保余额", "上市规则 §7.1.10"],
    ["子公司合同纠纷进展", "诉讼与仲裁", "法务部", "法务联络员", "disclosed", -1, "核对裁定送达及执行进展", "上市规则 §8.3.2"],
    ["园区环保许可续期", "经营及环境安全风险", "安全环保部", "环保联络员", "review", 9, "取得主管部门受理回执并复核影响", "上市规则 §8.3.8"],
    ["募投项目阶段性进展", "募集资金与资本运作", "项目管理部", "项目联络员", "disclosed", 13, "更新项目进度及募集资金使用情况", "上市规则 第2章第3节"],
    ["董事变动档案归集", "公司治理", "证券事务部", "证券事务联络员", "closed", -3, "已完成审议、披露及归档", "上市规则 §8.3.8"]
  ];
  return fixtures.map(([title,category,department,owner,stage,offset,next,basis],index) => {
    const received = dateAt(Math.min(offset - 1,-2),"10:15");
    return {
      id:"DEMO-" + year + "-" + String(index + 1).padStart(3,"0"),
      title, category, department, owner, stage, due:dateAt(offset), next, basis,
      entity:index === 3 || index === 4 ? "模拟控股子公司" : "模拟上市公司",
      trigger:"模拟业务线索待证券事务部门复核", awareness:received,
      reportDue:dateAt(Math.min(offset - 1,-2),"23:59"), reportAt:dateAt(Math.min(offset - 1,-2),"11:30"),
      receiver:"证券事务联络员（模拟）",
      disclosureTrigger:stage === "waiting" ? dateAt(-1,"15:30") : "",
      disclosureDue:stage === "waiting" ? dateAt(4,"17:00") : "",
      disclosedAt:stage === "disclosed" || stage === "closed" ? dateAt(-4,"17:30") : "",
      decision:stage === "review" ? "待核实事实、金额口径及事项触发点。" : "演示研判记录，以实际政策与董秘复核为准。",
      summary:"模拟事项，用于查看内部报告、审议或进展跟踪的登记方式。",
      history:[{at:received,text:"载入模拟事项"}]
    };
  });
}

function loadRecords() {
  try {
    const saved = localStorage.getItem(storageKey);
    if (saved) {
      const list = JSON.parse(saved);
      if (Array.isArray(list) && list.every(row => row && typeof row.id === "string" &&
          typeof row.title === "string" && Array.isArray(row.history))) return list;
    }
  } catch {}
  return exampleRecords();
}

let records = loadRecords();
let route = "overview";
let query = "";
let selectedCategory = "";
let selectedStage = "";
let quick = "all";
let toastTimer;
const deadlineTypes = {reportDue:"内部报告", disclosureDue:"拟披露", due:"跟踪动作"};

function pendingDeadlines(row) {
  if (row.stage === "closed") return [];
  return Object.entries(deadlineTypes)
    .filter(([key]) => row[key] && !(key === "reportDue" && row.reportAt) &&
      !(key === "disclosureDue" && row.disclosedAt))
    .map(([key,label]) => ({time:row[key],label}))
    .sort((a,b) => a.time.localeCompare(b.time));
}

function remaining(row, now) {
  const first = pendingDeadlines(row)[0];
  if (!first) return "";
  if (first.time < now) return "late";
  if (first.time <= dateAt(7,"23:59")) return "soon";
  return "";
}

function tableRows() {
  const needle = query.trim().toLocaleLowerCase();
  const now = stamp();
  return records.filter(row => {
    if (route === "deadlines" && !pendingDeadlines(row).length) return false;
    if (selectedCategory && row.category !== selectedCategory) return false;
    if (selectedStage && row.stage !== selectedStage) return false;
    if (needle && ![row.title,row.id,row.owner,row.department,row.entity,row.next]
      .some(value => String(value ?? "").toLocaleLowerCase().includes(needle))) return false;
    if (quick === "open") return row.stage !== "closed";
    if (quick === "closed") return row.stage === "closed";
    if (quick === "late" || quick === "soon") return remaining(row,now) === quick;
    return true;
  }).sort((a,b) => {
    const nextA = pendingDeadlines(a)[0]?.time ?? "9999";
    const nextB = pendingDeadlines(b)[0]?.time ?? "9999";
    return nextA.localeCompare(nextB);
  });
}

function badge(row) {
  return '<span class="badge ' + (stageStyle[row.stage] || "closed") + '">' + esc(stages[row.stage] || "待研判") + "</span>";
}

function paintMetrics() {
  const now = stamp();
  const active = records.filter(record => record.stage !== "closed").length;
  const soon = records.filter(record => remaining(record,now) === "soon").length;
  const late = records.filter(record => remaining(record,now) === "late").length;
  const metrics = [
    ["全部事项", records.length, "模拟台账记录", "list", "", "all"],
    ["办理中", active, "含已披露待跟踪", "check", "teal", "open"],
    ["7日内到期", soon, "按最近待办节点", "clock", "amber", "soon"],
    ["已逾期", late, "需优先核查", "alert", "rose", "late"]
  ];
  $("#metrics").innerHTML = metrics.map(([name,value,caption,symbol,tone,filter]) =>
    '<button class="metric" data-action="metric" data-filter="' + filter + '"><span><span class="metric-label">' +
    name + '</span><span class="metric-value">' + value + '</span><span class="metric-caption">' + caption +
    '</span></span><span class="metric-icon ' + tone + '">' + icon(symbol) + "</span></button>").join("");
  const count = $("#nav-count");
  count.textContent = late + soon;
  count.hidden = late + soon === 0;
}

function option(value,label,selected) {
  return '<option value="' + esc(value) + '"' + (value === selected ? " selected" : "") + ">" + esc(label) + "</option>";
}

function tablePanel() {
  const reminders = route === "deadlines";
  const localFilters = reminders ? ["all","soon","late"] : Object.keys(quickFilters);
  return '<section class="panel" aria-labelledby="table-title"><header class="panel-head"><div class="panel-title">' +
    '<h2 id="table-title">' + (reminders ? "待办期限" : "事项清单") + '</h2><small id="row-count"></small></div>' +
    '<div class="panel-actions"><button class="button button-outline" data-action="export">' + icon("download") +
    '导出 CSV</button>' + (route === "ledger" ? '<button class="button button-primary" data-action="new">' + icon("plus") + "新建事项</button>" : "") + '</div></header>' +
    '<div class="filters"><label class="search-box">' + icon("search") +
    '<input type="search" id="search" aria-label="搜索事项、部门或负责人" placeholder="搜索事项、部门或负责人" value="' + esc(query) + '"></label>' +
    '<label class="select-box"><select id="category-filter" aria-label="事项类别">' +
    option("","全部类别",selectedCategory) + categories.map(value => option(value,value,selectedCategory)).join("") +
    '</select>' + icon("chevron") + '</label><label class="select-box"><select id="stage-filter" aria-label="办理状态">' +
    option("","全部状态",selectedStage) + Object.entries(stages).map(([key,label]) => option(key,label,selectedStage)).join("") +
    '</select>' + icon("chevron") + '</label></div><div class="quick-tabs" aria-label="快捷筛选">' +
    localFilters.map(key => '<button class="quick-tab" data-action="quick" data-filter="' + key + '" aria-pressed="' +
      (key === quick) + '">' + quickFilters[key] + "</button>").join("") +
    '</div><div id="table-content"></div><div class="table-foot"><span id="table-summary"></span>' +
    '<button class="text-button" data-action="clear">清除筛选</button></div></section>';
}

function paintTable() {
  const rows = tableRows();
  const now = stamp();
  $("#row-count").textContent = rows.length + " 条";
  $("#table-summary").textContent = "北京时间 · 按最近待办排序";
  document.querySelectorAll(".quick-tab").forEach(button =>
    button.setAttribute("aria-pressed", String(button.dataset.filter === quick)));
  const target = $("#table-content");
  if (!rows.length) {
    target.innerHTML = '<div class="empty"><strong>暂无符合条件的事项</strong>可清除筛选查看其他记录。</div>';
    return;
  }
  const cells = ["事项名称","事项类别","主责部门","办理状态","最近待办期限","下一步"];
  target.innerHTML = '<div class="table-shell"><table class="ledger-table"><thead><tr>' +
    cells.map(label => '<th scope="col">' + label + "</th>").join("") + '</tr></thead><tbody>' +
    rows.map(row => {
      const deadlines = pendingDeadlines(row);
      const due = deadlines[0];
      const timeClass = remaining(row,now);
      const extraDeadlines = route === "deadlines" ? deadlines.slice(1).map(item =>
        '<span class="extra-due">' + item.label + " · " + showTime(item.time) + "</span>").join("") : "";
      return '<tr><td><button class="item-title" data-action="detail" data-id="' + esc(row.id) + '">' + esc(row.title) +
        '</button><span class="item-id">' + esc(row.id) + '</span></td><td data-label="事项类别">' + esc(row.category) +
        '</td><td data-label="主责部门">' + esc(row.department) +
        (row.owner ? '<span class="owner-line">' + esc(row.owner) + "</span>" : "") + '</td><td data-label="办理状态">' + badge(row) +
        '</td><td data-label="最近待办期限"><span class="due ' + timeClass + '">' + showTime(due?.time) +
        (due ? '<small>' + (timeClass === "late" ? "已逾期 · " : "") + due.label + "</small>" : "") +
        '</span>' + extraDeadlines + '</td><td data-label="下一步">' + esc(row.next || "—") + "</td></tr>";
    }).join("") + "</tbody></table></div>";
}

function intro(title,description) {
  return '<header class="intro"><div><h1>' + title + '</h1><p>' + description + "</p></div></header>";
}

function references(links) {
  if (!links?.length) return "";
  return '<div class="reference-links">' + links.map(link => '<a href="' + esc(link.url) +
    '" target="_blank" rel="noopener noreferrer">' + esc(link.label) + '</a>').join("") + "</div>";
}

function referenceView() {
  const isRules = route === "rules";
  const data = window.ledgerRules ?? {categories:[],fields:[],sources:[]};
  const list = isRules ? data.categories : data.fields;
  const introduction = isRules ?
    intro("监管规则","按事项类型查看需要核对的触发条件、审议和进展披露要求。") :
    intro("台账字段建议","主表记录每项事项，按需要关联审议、披露、知情人和办理记录。");
  const notice = isRules ? "北交所上市规则第12.1条一般将“及时”界定为自起算日或触及披露时点起两个交易日内。特别规定的立即披露等期限按对应条款执行。台账时间由董秘复核填写。" :
    "公开演示中的编辑仅保存在当前浏览器。请使用模拟信息，内部正式台账应按角色分配访问权限。";
  return introduction + '<div class="rule-note">' + icon("info") + '<p>' + notice + '</p></div><div class="reference-grid">' +
    list.map(group => '<section class="reference-card"><h2>' + esc(group.title) + '</h2><p>' + esc(group.summary) +
      "</p><ul>" + group.items.map(item => "<li>" + esc(item) + "</li>").join("") + "</ul>" +
      references(group.refs) + "</section>").join("") + "</div>" +
    (isRules ? '<section class="source-panel"><h2>官方规则与公告</h2>' + references(data.sources) + "</section>" : "");
}

function paintView() {
  $("#location-page").textContent = views[route];
  document.querySelectorAll(".nav-item").forEach(button => {
    if (button.dataset.route === route) {
      button.setAttribute("aria-current","page");
      button.scrollIntoView({block:"nearest",inline:"nearest"});
    } else button.removeAttribute("aria-current");
  });
  $("#hero").hidden = route !== "overview";
  $("#metrics").hidden = route !== "overview";
  paintMetrics();
  const target = $("#work");
  if (route === "rules" || route === "fields") {
    target.innerHTML = referenceView();
  } else {
    const heading = route === "deadlines" ?
      intro("期限提醒","集中查看尚未完成的内部报告、拟披露和后续跟踪节点。") :
      route === "ledger" ? intro("事项台账","按类别、部门和办理状态筛选，查看每项事项的记录。") : "";
    target.innerHTML = heading + tablePanel();
    paintTable();
  }
}

function changeRoute(to,filter = "all") {
  if (!Object.hasOwn(views,to)) to = "overview";
  const hash = to === "overview" ? "" : "#" + to;
  if (location.hash !== hash) window.history.pushState(null,"",location.pathname + location.search + hash);
  route = to;
  quick = filter;
  query = selectedCategory = selectedStage = "";
  paintView();
  window.scrollTo(0,0);
}

function showToast(text) {
  $("#toast").textContent = text;
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => { $("#toast").textContent = ""; },3500);
}

function persist() {
  try {
    localStorage.setItem(storageKey,JSON.stringify(records));
    return true;
  } catch {
    return false;
  }
}

function detailSection(title,fields) {
  return '<section class="detail-block"><h3>' + title + '</h3><dl class="detail-list">' +
    fields.map(([label,value]) => "<div><dt>" + label + "</dt><dd>" + (value || "—") + "</dd></div>").join("") +
    "</dl></section>";
}

function detail(row) {
  if (!row) return;
  const dialog = $("#detail-dialog");
  dialog.innerHTML = '<header class="dialog-head"><h2 id="detail-title">事项详情</h2><button class="icon-button" data-action="close" aria-label="关闭">' +
    icon("x") + '</button></header><div class="dialog-body"><div class="detail-heading">' + badge(row) +
    '<span class="item-id">' + esc(row.id) + '</span></div><h3 class="detail-name">' + esc(row.title) + "</h3>" +
    detailSection("基本信息", [["事项类别",esc(row.category)],["涉及主体",esc(row.entity)],["主责部门",esc(row.department)],["负责人",esc(row.owner)]]) +
    detailSection("内部报告", [["知悉或应知时间",showTime(row.awareness)],["内部报告期限",showTime(row.reportDue)],["实际报告时间",showTime(row.reportAt)],["接收人或签收",esc(row.receiver)]]) +
    detailSection("审议与披露", [["首次披露触发时点",showTime(row.disclosureTrigger)],["拟披露时间",showTime(row.disclosureDue)],
      ["实际披露时间",showTime(row.disclosedAt)],["公告编号或归档路径",esc(row.announcement)],["适用规则",esc(row.basis)],["研判及审议信息",esc(row.decision)]]) +
    detailSection("后续跟踪", [["跟踪动作期限",showTime(row.due)],["下一步",esc(row.next)]]) +
    '<section class="detail-block"><h3>事项摘要与触发依据</h3><p>' + esc(row.summary || "—") + '</p>' +
    (row.trigger ? "<p>" + esc(row.trigger) + "</p>" : "") + '</section><section class="detail-block"><h3>操作记录</h3><ol class="history">' +
    row.history.map(entry => "<li>" + showTime(entry.at) + " · " + esc(entry.text) + "</li>").join("") +
    '</ol></section></div><footer class="dialog-foot"><button class="button button-outline" data-action="close">关闭</button>' +
    '<button class="button button-primary" data-action="edit" data-id="' + esc(row.id) + '">' + icon("edit") + "编辑事项</button></footer>";
  if (!dialog.open) dialog.showModal();
}

function editor(row) {
  const dialog = $("#editor-dialog");
  const record = row ?? {};
  const input = (name,label,type = "text",settings = "") =>
    "<label>" + label + '<input type="' + type + '" name="' + name + '" value="' + esc(record[name]) +
    '" ' + settings + "></label>";
  const area = (name,label) => '<label class="wide">' + label +
    '<textarea name="' + name + '" maxlength="1000">' + esc(record[name]) + "</textarea></label>";
  const select = (name,label,options) => "<label>" + label + '<select name="' + name + '">' + options + "</select></label>";
  const section = (heading,items) => '<section class="form-section"><h3>' + heading + '</h3><div class="form-grid">' + items.join("") + "</div></section>";
  dialog.innerHTML = '<form id="item-form" data-id="' + esc(record.id) + '"><header class="dialog-head"><h2 id="editor-title">' +
    (row ? "编辑事项" : "新建事项") + '</h2><button type="button" class="icon-button" data-action="close" aria-label="关闭">' +
    icon("x") + '</button></header><div class="dialog-body"><p class="form-note">请填写模拟信息。日期时间均为北京时间，本次修改仅保存于当前浏览器。</p>' +
    section("基本信息", [
      input("title","事项名称（必填）","text",'required maxlength="100" autofocus'),
      select("category","事项类别",categories.map(name => option(name,name,record.category)).join("")),
      input("department","主责部门（必填）","text",'required maxlength="40"'),input("owner","负责人","text",'maxlength="40"'),
      input("entity","涉及主体","text",'maxlength="100"'),
      select("stage","办理状态",Object.entries(stages).map(([key,label]) => option(key,label,record.stage)).join("")),
      area("summary","事项摘要")
    ]) + section("内部报告", [
      input("awareness","知悉或应知时间","datetime-local"),input("reportDue","内部报告期限","datetime-local"),
      input("reportAt","实际报告时间","datetime-local"),input("receiver","接收人或签收","text",'maxlength="100"'),
      area("trigger","触发情况及依据")
    ]) + section("审议与披露", [
      input("disclosureTrigger","首次披露触发时点","datetime-local"),input("disclosureDue","拟披露时间","datetime-local"),
      input("disclosedAt","实际披露时间","datetime-local"),input("announcement","公告编号或归档路径","text",'maxlength="250"'),
      input("basis","适用规则","text",'maxlength="200"'),area("decision","研判及审议信息")
    ]) + section("后续跟踪", [
      input("due","跟踪动作期限","datetime-local"),input("next","下一步","text",'maxlength="160"')
    ]) + '</div><footer class="dialog-foot"><button type="button" class="button button-outline" data-action="close">取消</button>' +
    '<button class="button button-primary" type="submit">保存事项</button></footer></form>';
  if (!dialog.open) dialog.showModal();
}

function csvValue(value) {
  const valueText = String(value ?? "");
  const safe = /^[\s]*[=+@-]|^[\t\r\n]/.test(valueText) ? "'" + valueText : valueText;
  return '"' + safe.replace(/"/g,'""') + '"';
}

function exportRows() {
  const columns = [
    ["id","事项编号"],["title","事项名称"],["category","事项类别"],["entity","涉及主体"],["department","主责部门"],
    ["owner","负责人"],["stage","办理状态"],["awareness","知悉或应知时间"],["reportDue","内部报告期限"],
    ["reportAt","实际报告时间"],["receiver","接收人或签收"],["disclosureTrigger","首次披露触发时点"],
    ["disclosureDue","拟披露时间"],["disclosedAt","实际披露时间"],["announcement","公告编号或归档路径"],
    ["basis","适用规则"],["decision","研判及审议信息"],["due","跟踪动作期限"],["next","下一步"],
    ["trigger","触发情况及依据"],["summary","事项摘要"]
  ];
  const rows = tableRows();
  if (!rows.length) {
    showToast("当前筛选没有可导出的事项");
    return;
  }
  const lines = [columns.map(([,label]) => csvValue(label)).join(","),
    ...rows.map(row => columns.map(([name]) => csvValue(name === "stage" ? stages[row.stage] : row[name])).join(","))];
  const file = new Blob(["\uFEFF",lines.join("\r\n")],{type:"text/csv;charset=utf-8"});
  const url = URL.createObjectURL(file);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = "重大事项台账-演示-" + stamp().slice(0,10) + ".csv";
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url),1000);
  showToast("已导出当前筛选的 " + rows.length + " 条模拟事项");
}

function findRecord(id) {
  return records.find(row => row.id === id);
}

document.addEventListener("click", event => {
  if (event.target.closest(".skip-link")) {
    event.preventDefault();
    $("#main").focus();
    $("#main").scrollIntoView();
    return;
  }
  const button = event.target.closest("button");
  if (!button) return;
  const {route:destination,action,filter,id} = button.dataset;
  if (destination) return changeRoute(destination);
  switch (action) {
    case "new": editor(); break;
    case "detail": detail(findRecord(id)); break;
    case "edit": {
      const record = findRecord(id);
      if (record) editor(record);
      break;
    }
    case "close": button.closest("dialog")?.close(); break;
    case "metric": changeRoute(filter === "late" || filter === "soon" ? "deadlines" : "ledger",filter); break;
    case "quick": quick = filter; paintTable(); break;
    case "clear":
      quick = "all"; query = selectedCategory = selectedStage = "";
      $("#search").value = $("#category-filter").value = $("#stage-filter").value = "";
      paintTable(); break;
    case "export": exportRows(); break;
    case "reset": $("#reset-dialog").showModal(); break;
    case "confirm-reset":
      records = exampleRecords();
      try { localStorage.removeItem(storageKey); } catch {}
      button.closest("dialog").close();
      changeRoute(route);
      showToast("已恢复示例数据");
      break;
  }
});

document.addEventListener("input", event => {
  if (event.target.id === "search") {
    query = event.target.value;
    paintTable();
  } else if (event.target.name === "title" || event.target.name === "department") {
    event.target.setCustomValidity("");
  }
});

document.addEventListener("change", event => {
  if (event.target.id === "category-filter") {
    selectedCategory = event.target.value;
    paintTable();
  } else if (event.target.id === "stage-filter") {
    selectedStage = event.target.value;
    paintTable();
  }
});

document.addEventListener("submit", event => {
  const form = event.target;
  if (form.id !== "item-form") return;
  event.preventDefault();
  const values = Object.fromEntries(Array.from(new FormData(form),([key,value]) => [key,value.trim()]));
  for (const required of ["title","department"]) {
    if (!values[required]) {
      const field = form.elements.namedItem(required);
      field.setCustomValidity("请输入有效内容");
      field.reportValidity();
      return;
    }
  }
  const prior = findRecord(form.dataset.id);
  const at = stamp();
  const id = prior?.id ?? "DEMO-" + at.slice(0,4) + "-" + String(records.length + 1).padStart(3,"0");
  const eventText = !prior ? "新增模拟事项" : prior.stage === values.stage ? "更新事项记录" :
    "状态变更为" + stages[values.stage];
  const row = {...values,id,history:[{at,text:eventText},...(prior?.history ?? [])]};
  records = prior ? records.map(item => item.id === id ? row : item) : [...records,row];
  const saved = persist();
  $("#editor-dialog").close();
  if (prior) {
    paintMetrics();
    if ($("#table-content")) paintTable();
  } else {
    changeRoute("ledger");
  }
  detail(row);
  showToast(saved ? "模拟事项已保存" : "本次修改仅在页面关闭前有效");
});

const syncRoute = () => {
  const requested = location.hash.slice(1);
  changeRoute(Object.hasOwn(views,requested) ? requested : "overview");
};
window.addEventListener("popstate",syncRoute);
window.addEventListener("hashchange",syncRoute);
$("#today").textContent = new Intl.DateTimeFormat("zh-CN", {
  timeZone:zone,year:"numeric",month:"long",day:"numeric",weekday:"short"
}).format(new Date());
syncRoute();
