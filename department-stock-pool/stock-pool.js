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
  function dataColumns(){return [['昨日收盘（元）','close'],['收盘涨幅','change'],['总市值（亿元）','marketCapYi'],['年初至今涨幅','ytd'],['近20日涨幅','return20d'],['推荐理由','reason']]}
  function sourceLink(s){if(!s||typeof s.url!=='string'||!/^https:\/\/[A-Za-z0-9.-]+(?:\/|$)/.test(s.url))return null;var a=el('a','',s.label||'行情来源');a.href=s.url;a.target='_blank';a.rel='noopener noreferrer';return a}
  function stockReason(m,row){if(row.reason)return row.reason;if(m.kind==='volume-ma10'&&row.volumeMultiple)return '源策略命中：放量 '+row.volumeMultiple+' 倍，回踩10日均线；今低 '+row.low+'，MA10 '+row.ma10+'，收盘 '+row.close+'。';return row.theme||'来源未提供详细理由'}
  function marketValues(m,row,r){return row.market||{date:m.kind==='volume-ma10'?r.date:null,close:row.close,change:row.change}}
  function renderRecord(m,r,target){
    target.replaceChildren();var items=validItems(r);
    var info=r.date+' · '+items.length+' 只'+(r.matchedCount!==undefined?'（原筛选共 '+r.matchedCount+' 只，展示前 '+items.length+'）':'')+(r.sourceUpdated?' · 来源生成 '+r.sourceUpdated:'');
    if(r.title)info+=' · '+r.title;target.appendChild(el('p','pool-date-note',info));
    if(!items.length){target.appendChild(el('p','pool-empty','本期来源无有效入选标的。'));return}
    var quoteDates=Array.from(new Set(items.map(function(row){return marketValues(m,row,r).date}).filter(dateOk))).sort();
    target.appendChild(el('p','pool-date-note','行情日期：'+(quoteDates.length?quoteDates.join('、'):'待核实')+' · 昨日收盘指采集时最近完整交易日，历史记录以当期行情日为准。'));
    var columns=dataColumns(),wrap=el('div','pool-table-wrap'),table=el('table'),thead=el('thead'),tr=el('tr');
    tr.appendChild(el('th','','股票 / 代码'));columns.forEach(function(c){tr.appendChild(el('th','',c[0]))});thead.appendChild(tr);table.appendChild(thead);
    var tbody=el('tbody');
    items.forEach(function(row){
      var tr=el('tr'),name=el('td','',row.name),market=marketValues(m,row,r);
      name.appendChild(el('span','pool-code',row.code));
      var sourceLinks=Array.isArray(market.sources)?market.sources.map(sourceLink).filter(Boolean):[];
      if(sourceLinks.length){var details=el('details','pool-quote-sources');details.appendChild(el('summary','','行情来源'));sourceLinks.forEach(function(a){details.appendChild(a)});name.appendChild(details)}
      tr.appendChild(name);
      columns.forEach(function(c){
        var key=c[1],value=key==='reason'?stockReason(m,row):market[key];
        var isPct=['change','ytd','return20d'].indexOf(key)>=0,cls=key==='reason'?'pool-reason':(isPct&&typeof value==='string'?(value.startsWith('+')?'pool-up':value.startsWith('-')?'pool-down':''):'pool-num');
        var td=el('td',cls,value===undefined||value===null||value===''?(key==='ytd'&&market.ytdMissing?market.ytdMissing:'—'):value);
        if(key==='reason')td.appendChild(el('span','pool-reason-type',row.reasonType||(m.kind==='volume-ma10'?'源策略命中说明':'来源逻辑摘要')));
        if(key==='close'&&quoteDates.length>1&&market.date)td.appendChild(el('span','pool-code',market.date));
        tr.appendChild(td)
      });tbody.appendChild(tr)
    });table.appendChild(tbody);wrap.appendChild(table);target.appendChild(wrap);
    target.appendChild(el('p','pool-date-note pool-method','年初至今：以调整后上年末收盘为基准；近20日：公开20交易日涨幅或历史收盘计算；市值为行情日人民币亿元。— 表示未获得可靠同日数据。'));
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
