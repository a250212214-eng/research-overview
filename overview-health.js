// Shared by the overview and the read-only scheduled check. All dates are in China time.
const site='https://a250212214-eng.github.io/research-overview/';
const api='https://api.github.com/repos/a250212214-eng/research-overview/git/trees/main?recursive=1';
const browser=typeof document!=='undefined';
const day=86400000;
function calendar(now=Date.now()){
 const time=new Date(now+8*3600000);
 const date=n=>new Date(+time-n*day).toISOString().slice(0,10);
 let lag=time.getUTCHours()<9?2:1, business=lag;
 while([0,6].includes(new Date(date(business)).getUTCDay())) business++;
 return {daily:date(lag),live:date(time.getUTCHours()<11?1:0),weekly:date(9),business:date(business),stamp:time.toISOString().slice(0,16).replace('T',' ')};
}
const feeds=[
 ['daily','每日日报',/^\d{4}-\d\d\/(\d{4}-\d\d-\d\d)\.html$/,'daily'],
 ['brief','每日10分钟',/^\d{4}-\d\d\/10min\/(\d{4}-\d\d-\d\d)\.html$/,'business'],
 ['weekly','每周复盘',/^\d{4}-\d\d\/weekly-(\d{8})\.html$/,'weekly'],
 ...[['live','当日快讯'],['jiuyan','韭研公社'],['cnstock','上证报'],['hibor','慧博研报']].map(([k,n])=>[k,n,new RegExp('^'+k+'/(\\d{4}-\\d\\d-\\d\\d)\\.html$'),k==='live'?'live':'business'])
];
function catalog(paths){
 return Object.fromEntries(feeds.map(([key,,re])=>[key,paths.flatMap(path=>{
  const m=path.match(re);
  if(!m)return [];
  const date=m[1].replace(/^(\d{4})(\d\d)(\d\d)$/,'$1-$2-$3');
  if(!Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date)return [];
  return [{date,path}];
 }).sort((a,b)=>b.date.localeCompare(a.date))]));
}
async function read(path,head=false){
 const remote=path===api;
 const r=await fetch(remote?api:site+path+'?check='+Math.floor(Date.now()/300000),{
  cache:'no-store',signal:AbortSignal.timeout(remote&&browser?4000:15000),method:head?'HEAD':'GET',
  headers:remote&&!browser&&process.env.GH_TOKEN?{Authorization:'Bearer '+process.env.GH_TOKEN}:{}
 });
 if(!r.ok)throw Error('HTTP '+r.status);
 return head?'':r.text();
}
let cache,checked=0;
async function inventory(){
 if(cache&&Date.now()-checked<900000)return cache;
 const tree=JSON.parse(await read(api));
 if(tree.truncated||!tree.tree?.length)throw Error('目录不完整');
 cache=catalog(tree.tree.filter(f=>f.type==='blob'&&f.size>0).map(f=>f.path));
 checked=Date.now();return cache;
}
async function inspect(){
 const now=calendar(), rows=[], issues=[];
 function record(name,date,msg='',archive=false){
  rows.push({name,date,msg,archive});
  if(msg&&!archive)issues.push(name+' · '+msg);
 }
 const safe=async p=>{try{return await read(p)}catch{return ''}};
 // Published pages are the primary source in the browser; the repository tree is supplementary.
 // Browser checks use the published lightweight indexes and directory pages. Only the Node/Actions check scans the Git tree.
 const [all,json,...pages]=await Promise.all([browser?Promise.resolve(null):inventory().catch(()=>null),...['daily-index.json','jiuyan.html','cnstock.html','hibor.html','gzh-monitor.html','live.html'].map(safe)]);
 if(!all)record('仓库目录','—',browser?'站内目录模式（GitHub 目录暂不可用）':'核对失败，使用页面目录，部分统计不可用',browser);
 const lists=all?{...all}:{};
 try{
  const d=JSON.parse(json), paths=Object.values(d.dates);
  const entries=catalog(paths).daily;
  if(!entries.length||entries.length!==d.count||entries.some(x=>d.dates[x.date]!==x.path||!x.path.startsWith(x.date.slice(0,7)+'/')))throw Error();
  if(all&&(all.daily.length!==entries.length||all.daily.some(x=>d.dates[x.date]!==x.path)))record('日报索引',entries[0].date,'与仓库不一致，请核对发布进度');
  lists.daily=entries;
 }catch{record('日报索引','—','读取或校验失败，保留已有目录');delete lists.daily}
 for(const [i,key] of ['jiuyan','cnstock','hibor'].entries()){
  const found=catalog([...new Set(Array.from(pages[i].matchAll(/href=["']([^"']+\.html)["']/g),m=>m[1]))])[key];
  if(!found.length||all&&found.map(x=>x.path).join()!==all[key].map(x=>x.path).join())record(key+' 目录','—','目录缺失或与归档不同步');
  if(found.length)lists[key]=found;
 }
 // The live homepage declares its own latest date. Confirm the dated archive below;
 // do not require anonymous access to the GitHub tree to check freshness.
 if(!all){
  const liveDate=pages[4].match(/<title>\s*当日快讯\s*[·・]\s*(\d{4}-\d\d-\d\d)\s*<\/title>/i)?.[1];
  if(liveDate)lists.live=catalog(['live/'+liveDate+'.html']).live;
 }
 if(browser&&!all){
  lists.weekly=catalog([...document.querySelectorAll('#sec-weekly .w-item')].map(a=>a.getAttribute('href'))).weekly;
  const months=[...new Set((lists.daily||[]).map(x=>x.date.slice(0,7)))];
  const dirs=await Promise.all(months.slice(0,12).map(async m=>{
   const html=await safe(m+'/10min/index.html');
   return Array.from(html.matchAll(/href=["'](\d{4}-\d\d-\d\d\.html)["']/g),x=>m+'/10min/'+x[1]);
  }));
  lists.brief=catalog([...new Set(dirs.flat())]).brief;
  if(lists.brief.length<document.querySelectorAll('#sec-brief .w-item').length)delete lists.brief;
 }
 const checks=await Promise.all(feeds.map(async ([k,name,,policy])=>{
  const items=lists[k],top=items?.[0];
  if(!top){delete lists[k];return [name,'—','未取得归档']}
  try{await read(top.path,true)}catch{delete lists[k];return [name,top.date,'最新文件不可访问']}
  return [name,top.date,top.date<now[policy]?'更新偏晚，请核对':''];
 }));
 checks.forEach(x=>record(...x));
 const stamp=pages[3].match(/更新于\s*(\d{4}-\d\d-\d\d \d\d:\d\d)/)?.[1];
 record('公众号监控',stamp||'—',!stamp?'无法读取更新时间':stamp.slice(0,10)<now.live?'更新偏晚，请核对':'');
 return {now,rows,issues,lists,staticOnly:!all};
}

if(browser){
 const $=sel=>document.querySelector(sel), wrap=$('#dailyList');
   function renderDailyIndex(data) {
    var valid = data;
    valid.sort(function(a,b){ return b.date.localeCompare(a.date); });
    var groups = {}, order = [];
    valid.forEach(function(item) {
      var month = item.date.slice(0,7);
      if (!groups[month]) { groups[month] = []; order.push(month); }
      groups[month].push(item);
    });

    var html = '';
    order.forEach(function(month) {
      html += '<div class="month-group"><div class="month-title">📁 ' + month
        + ' <span class="month-count">' + groups[month].length + ' 期</span></div><div class="d-list">';
      groups[month].forEach(function(item) {
        html += '<a class="d-item" href="' + item.path + '" target="_blank" rel="noopener">'
          + '<span class="d-date">' + item.date + '</span>'
          + '<span class="d-title">调研纪要日报</span>'
          + '<span class="d-tag">在线</span></a>';
      });
      html += '</div></div>';
    });
    wrap.innerHTML = html;
    filterDaily(document.getElementById('dailySearch').value);

    var count = valid.length;
    var h3 = document.querySelector('#sec-daily h3');
    if (h3) h3.innerHTML = h3.innerHTML.replace(/共\s*\d+\s*期/, '共 ' + count + ' 期');
    document.querySelectorAll('.stat').forEach(function(stat) {
      var key = stat.querySelector('.k'), value = stat.querySelector('.v');
      if (key && value && key.textContent.indexOf('每日日报') >= 0) value.textContent = count;
    });
    var card = document.querySelector('.ncard[href="#/stock/daily"] .s');
    if (card) card.textContent = count + ' 期 · 调研纪要';
  }


 const summary=$('#healthText'), button=$('#retry');
 const links={daily:'#/stock/daily',weekly:'#/stock/weekly',brief:'#/stock/brief',live:'live.html',jiuyan:'jiuyan.html',hibor:'hibor.html',cnstock:'cnstock.html'};
 function draw({now,rows,issues,lists,staticOnly}){
  if(lists.daily){
   if(lists.daily.length<wrap.querySelectorAll('.d-item').length)issues.push('日报数量减少，保留上次列表');
   else renderDailyIndex(lists.daily);
  }
  for(const k of ['weekly','brief']){
   if(!lists[k]?.length)continue;
   const box=$('#sec-'+k+' .box');
   box.querySelectorAll('.w-item,.empty').forEach(a=>a.remove());
   for(const item of lists[k]){
    const a=document.createElement('a');
    a.className='w-item';a.href=item.path;a.target='_blank';a.rel='noopener';
    a.textContent=item.date+(k==='weekly'?'　周度涨幅复盘':'　每日10分钟');
    box.append(a);
   }
   box.querySelector('h3 span').textContent='共 '+lists[k].length+' 期';
  }
  for(const [k,url] of Object.entries(links)){
   const list=lists[k],card=$('.ncard[href="'+url+'"] .s');
   if(list?.length){
    if(card)card.textContent=k==='live'&&staticOnly?'最新 · '+list[0].date:list.length+' 期 · '+list[0].date;
    const value=$('[data-total="'+k+'"]');if(value)value.textContent=list.length;
   }
  }
  $('#healthRows').replaceChildren(...rows.map(({name,date,msg,archive})=>{
   const tr=document.createElement('tr');
   for(const v of [name,date,msg||'已核对']){
    const td=document.createElement('td');td.textContent=v;tr.append(td);
   }
   if(msg&&!archive)tr.style.color='#a44108';
   return tr;
  }));
  if(!lists.brief)$('#sec-brief .empty')?.remove();
  $('#checked').textContent=now.stamp;
  summary.textContent=issues.length?'⚠ '+issues.join('；'):(staticOnly?'归档检查通过（站内目录）':'归档检查通过');
  summary.style.color=issues.length?'#a44108':'#167453';
  $('#dailyNotice').textContent=issues.filter(s=>s.includes('日报')||s.includes('仓库')).join('；');
  for(const k of ['brief','weekly'])$('#sec-'+k+' .notice').textContent=issues.filter(s=>s.includes(k==='brief'?'10分钟':'复盘')||s.includes('仓库')).join('；');
 }
 async function refresh(){
  if(button.disabled)return;
  button.disabled=true;
  try{draw(await inspect())}catch(e){summary.textContent='检查失败，保留上次结果，请重新检查';$('#dailyNotice').textContent=summary.textContent;console.error(e)}
  finally{button.disabled=false}
 }
 button.onclick=()=>{checked=0;refresh()};
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh()});
 window.addEventListener('pageshow',e=>{if(e.persisted)refresh()});
 setInterval(()=>{if(!document.hidden)refresh()},300000);
 refresh();
}else if(typeof module!=='undefined'){
 module.exports={calendar,catalog,inspect};
 if(require.main===module)(async()=>{
  const {rows,issues}=await inspect();
  console.table(rows);
  const home=await read('index.html');
  if(!home.includes('overview-health.js')||!home.includes('id="healthRows"'))issues.push('首页监控入口丢失，检查旧模板覆盖');
  for(const p of ['overview-health.js','live.html','zsxq-search.html','attribution.html','gzh-cicc.html','gzh-jisuanji.html','gzh-juyiting.html','gzh-zhaoshang.html','research.html']){
   try{await read(p,true)}catch{issues.push(p+' 无法访问')}
  }
  for(const msg of issues) console.error('::error::'+msg);
  if(issues.length)process.exitCode=1;
 })().catch(e=>{console.error(e);process.exitCode=1});
}
