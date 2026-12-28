(function(){
  'use strict';
  var section=document.getElementById('sec-stock-pool'),status=document.getElementById('pool-status'),metrics=document.getElementById('pool-metrics'),managers=document.getElementById('pool-managers'),retry=document.getElementById('pool-retry');
  if(!section||!status||!metrics||!managers||!retry)return;
  var loading=false,loadedAt=0;
  function el(tag,cls,text){var n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined&&text!==null)n.textContent=String(text);return n}
  function dateOk(v){if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v))return false;var d=new Date(v+'T00:00:00Z');return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===v}
  function safeRecords(m){var seen=Object.create(null);return (Array.isArray(m.records)?m.records:[]).filter(function(r){if(!r||!dateOk(r.date)||seen[r.date]||!Array.isArray(r.items))return false;seen[r.date]=true;return true}).sort(function(a,b){return b.date.localeCompare(a.date)})}
  function validItems(r){var seen=Object.create(null);return (r&&Array.isArray(r.items)?r.items:[]).filter(function(x){if(!x||typeof x.name!=='string'||!x.name.trim()||typeof x.code!=='string'||!/^\d{6}$/.test(x.code)||seen[x.code])return false;seen[x.code]=true;return true})}
  function metric(number,label){var n=el('div','pool-metric');n.appendChild(el('strong','',number));n.appendChild(el('span','',label));metrics.appendChild(n)}
  function dataColumns(kind){if(kind==='recommendation')return [['模式','group'],['主题方向','theme'],['状态','status'],['参考价','price']];if(kind==='volume-ma10')return [['今收','close'],['涨跌幅','change'],['今低','low'],['MA10','ma10'],['放量倍数','volumeMultiple']];return [['说明','detail']]}
  function renderRecord(m,r,target){
    target.replaceChildren();var items=validItems(r);
    var info=r.date+' · '+items.length+' 只'+(r.matchedCount!==undefined?'（原筛选共 '+r.matchedCount+' 只，展示前 '+items.length+'）':'')+(r.sourceUpdated?' · 来源生成 '+r.sourceUpdated:'');
    if(r.title)info+=' · '+r.title;target.appendChild(el('p','pool-date-note',info));
    if(!items.length){target.appendChild(el('p','pool-empty','本期来源无有效入选标的。'));return}
    var columns=dataColumns(m.kind),wrap=el('div','pool-table-wrap'),table=el('table'),thead=el('thead'),tr=el('tr');
    tr.appendChild(el('th','','股票 / 代码'));columns.forEach(function(c){tr.appendChild(el('th','',c[0]))});thead.appendChild(tr);table.appendChild(thead);
    var tbody=el('tbody');items.forEach(function(row){var tr=el('tr'),name=el('td','',row.name);name.appendChild(el('span','pool-code',row.code));tr.appendChild(name);columns.forEach(function(c){var value=row[c[1]];var cls=c[1]==='change'&&typeof value==='string'?(value.startsWith('+')?'pool-up':value.startsWith('-')?'pool-down':''):'';tr.appendChild(el('td',cls,value===undefined||value===null||value===''?'—':c[1]==='volumeMultiple'?'×'+value:value))});tbody.appendChild(tr)});table.appendChild(tbody);wrap.appendChild(table);target.appendChild(wrap);
  }
  function renderManager(m,records){
    var card=el('article','box pool-manager'),head=el('div','pool-manager-head'),label=el('div'),h=el('h3','',m.name);label.appendChild(h);label.appendChild(el('p','pool-strategy',m.strategy||''));head.appendChild(label);
    if(typeof m.source==='string'&&/^https:\/\/[A-Za-z0-9.-]+(?:\/|$)/.test(m.source)){var link=el('a','pool-source','查看来源 ↗');link.href=m.source;link.target='_blank';link.rel='noopener noreferrer';head.appendChild(link)}card.appendChild(head);
    if(!records.length){card.appendChild(el('p','pool-empty','尚无可核对的历史记录。'));managers.appendChild(card);return}
    var meta=el('div','pool-meta'),select=el('select');select.setAttribute('aria-label',m.name+' 股票池日期');
    records.forEach(function(r,i){var option=el('option','',r.date+(i===0?' · 最新':''));option.value=r.date;select.appendChild(option)});meta.appendChild(el('span','','查看历史日期'));meta.appendChild(select);meta.appendChild(el('span','','已归档 '+records.length+' 期'));card.appendChild(meta);
    var content=el('div','pool-report');card.appendChild(content);renderRecord(m,records[0],content);
    select.addEventListener('change',function(){var r=records.find(function(r){return r.date===select.value});if(r)renderRecord(m,r,content)});managers.appendChild(card);
  }
  function render(data){
    if(!data||data.version!==1||!Array.isArray(data.managers))throw new Error('Invalid data');
    var list=data.managers.filter(function(m){return m&&typeof m.id==='string'&&typeof m.name==='string'}).map(function(m){return {m:m,records:safeRecords(m)}});
    var total=0,codes=Object.create(null);list.forEach(function(x){var items=validItems(x.records[0]);total+=items.length;items.forEach(function(row){codes[row.code]=(codes[row.code]||0)+1})});
    metrics.replaceChildren();managers.replaceChildren();metric(list.length,'管理人');metric(total,'各池最新入选总数');metric(Object.keys(codes).filter(function(code){return codes[code]>1}).length,'跨池重复标的');status.textContent=data.updatedAt?'最近归档变更：'+data.updatedAt+'（北京时间）':'已读取股票池';
    list.forEach(function(x){renderManager(x.m,x.records)});
    if(!list.length)managers.appendChild(el('p','pool-empty','暂无管理人股票池。'));
  }
  async function load(force){
    if(!section.classList.contains('on')||loading||(!force&&Date.now()-loadedAt<60000))return;loading=true;retry.hidden=true;
    try{var response=await fetch('department-stock-pool/data.json',{cache:'no-store'});if(!response.ok)throw new Error('HTTP '+response.status);render(await response.json());loadedAt=Date.now()}
    catch(err){status.textContent='股票池暂时无法读取，请稍后重试。';retry.hidden=false}finally{loading=false}
  }
  retry.addEventListener('click',function(){load(true)});window.addEventListener('hashchange',function(){load(false)});window.addEventListener('load',function(){load(false)});load(false);
}());
