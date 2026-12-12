'use strict';

const byId = id => document.getElementById(id);
const cover = byId('cover-visual');
const groups = byId('groups');
const groupNav = byId('group-nav');
const groupBy = byId('group-by');
const box = byId('search');
const viewer = byId('viewer');
const status = byId('status');
const monthNames = ['一月','二月','三月','四月','五月','六月','七月','八月','九月','十月','十一月','十二月'];
const cuisines = {
  chinese: '中餐',
  western: '西餐',
  southeast: '东南亚餐',
  japanese: '日料',
  korean: '韩餐',
  mexican: '墨西哥餐',
  unknown: '菜系待确认'
};
let all = [], visible = [], activeIndex = 0, previousFocus = null, observer = null;
const byPhoto = new Map();
const clean = value => value == null ? '' : String(value).trim();
const el = (tag, className, value) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (value !== undefined) node.textContent = value;
  return node;
};
function monthKey(item) { return clean(item.taken).slice(0,7); }
function locationText(item) { return clean(item.locality) || '悉尼'; }
function venueText(item) {
  const name = clean(item.venue);
  switch (item.venueStatus) {
    case 'confirmed': return name ? '餐厅 · ' + name : '餐厅待核实';
    case 'probable': return name ? '较可能 · ' + name : '餐厅待核实';
    case 'candidate': return name ? '候选餐厅 · ' + name : '餐厅待核实';
    case 'site_only': return '场地 · ' + name;
    case 'not_applicable': return name || '无可识别的餐厅';
    default: return name && !/待核实|未核实|未知|不详|待确认|未确认/.test(name) ? '未核实 · ' + name : (name || '餐厅待核实');
  }
}
function makeMark(item, className) {
  const mark = el('span',className);
  mark.append(el('span','stamp-city',locationText(item)),el('span','stamp-venue',venueText(item)));
  return mark;
}
function shortTime(item) {
  const t = clean(item.taken);
  return t.slice(5,10).replace('-', '月') + '日 ' + t.slice(11,16);
}
function calendarDate(iso) {
  const [year,month,day]=iso.slice(0,10).split('-');
  return year + '年' + Number(month) + '月' + Number(day) + '日';
}
function imageButton(item, kind, eager=false) {
  const button=el('button',kind);
  button.type='button';
  button.dataset.id=item.id;
  button.setAttribute('aria-label','放大照片 ' + item.filename + '，' + (item.note||locationText(item)));
  const img=el('img');
  img.src=item.thumb;
  img.alt=clean(item.note) || '用餐照片';
  img.loading=eager?'eager':'lazy';
  img.decoding='async';
  if (eager) img.fetchPriority='high';
  if (item.w && item.h) { img.width=item.w; img.height=item.h; }
  button.append(img);
  return button;
}
function buildCover() {
  const latest=all[0], earliest=all[all.length-1];
  const lastMonth=monthKey(latest), firstMonth=monthKey(earliest);
  const years=firstMonth.slice(0,4)===lastMonth.slice(0,4);
  byId('date-range').textContent=years ? firstMonth.slice(0,4)+' 年 · '+Number(firstMonth.slice(5))+' 月 — '+Number(lastMonth.slice(5))+' 月' :
    firstMonth.replace('-',' 年 ')+' 月 — '+lastMonth.replace('-',' 年 ')+' 月';
  byId('collection-count').textContent=all.length+' 张照片 · '+new Set(all.map(monthKey)).size+' 个月';
  const main=imageButton(latest,'hero-main',true);
  main.append(makeMark(latest,'stamp hero-stamp'),el('span','hero-caption',calendarDate(latest.taken)));
  const alternate=all.find((p,i)=>i>=2 && p.note!==latest.note) || all[1];
  cover.replaceChildren(main);
  if (alternate) {
    const second=imageButton(alternate,'hero-small',true);
    second.append(makeMark(alternate,'stamp hero-small-stamp'));
    cover.append(second);
  }
}
function card(item) {
  const figure=el('figure','card');
  const button=imageButton(item,'card-image');
  button.append(makeMark(item,'stamp'));
  const caption=el('figcaption');
  caption.append(el('p','card-caption',clean(item.note) || '用餐照片'));
  if (clean(item.brand)) caption.append(el('p','card-brand','画面品牌 · '+clean(item.brand)));
  const meta=el('p','card-meta');
  const time=el('time','',shortTime(item));
  time.dateTime=item.taken.replace(' ','T');
  meta.append(time,el('span','',item.filename));
  caption.append(meta);
  figure.append(button,caption);
  return figure;
}
function searchText(item) {
  return [item.filename,item.taken,calendarDate(item.taken),cuisines[item.cuisine],item.note,item.locality,'悉尼',item.venue,item.venueAddress,venueText(item),item.brand,item.brand_detail,item.venueEvidence,item.id]
    .map(clean).join(' ').normalize('NFKC').toLocaleLowerCase();
}
function markGroup(key) {
  for (const a of groupNav.children) {
    if (a.dataset.key===key) a.setAttribute('aria-current','location'); else a.removeAttribute('aria-current');
  }
}
function followGroups() {
  if (observer) observer.disconnect();
  if (!('IntersectionObserver' in window)) return;
  observer=new IntersectionObserver(entries=>{
    const inView=entries.filter(e=>e.isIntersecting).sort((a,b)=>a.boundingClientRect.top-b.boundingClientRect.top);
    if(inView.length) markGroup(inView[0].target.dataset.key);
  },{rootMargin:'-52px 0px -60% 0px',threshold:0});
  for (const section of groups.children) observer.observe(section);
}
function render(query='') {
  const words=query.trim().normalize('NFKC').toLocaleLowerCase().split(/\s+/).filter(Boolean);
  const selectedStatus=byId('venue-filter').value;
  const byCuisine=groupBy.value==='cuisine';
  const matches=all.filter(p=>(!selectedStatus||p.venueStatus===selectedStatus)&&words.every(word=>p._search.includes(word)));
  const sets=byCuisine ? new Map(Object.keys(cuisines).map(key=>[key,[]])) : new Map();
  for (const item of matches) {
    const key=byCuisine ? item.cuisine : monthKey(item);
    if(!sets.has(key)) sets.set(key,[]);
    sets.get(key).push(item);
  }
  visible=Array.from(sets.values()).flat();
  byId('archive-title').textContent=byCuisine?'按菜系看餐桌':'按月看餐桌';
  groupNav.setAttribute('aria-label',byCuisine?'菜系索引':'月份索引');
  const bins=document.createDocumentFragment(), anchors=document.createDocumentFragment();
  for (const [key,items] of sets) {
    if(!items.length)continue;
    const [year,month]=key.split('-');
    const title=byCuisine?cuisines[key]:monthNames[Number(month)-1];
    const sectionId=groupBy.value+'-'+key;
    const anchor=el('a','',byCuisine?title:Number(month)+'月');
    if(byCuisine)anchor.append(el('span','nav-count',String(items.length)));
    anchor.href='#'+sectionId;
    anchor.dataset.key=key;
    anchor.setAttribute('aria-label',(byCuisine?title:year+'年'+title)+'，'+items.length+' 张');
    anchors.append(anchor);
    const section=el('section','month');
    section.id=sectionId;
    section.dataset.key=key;
    section.setAttribute('aria-labelledby','label-'+key);
    const heading=el('div','month-head');
    const h3=el('h3','',title);
    h3.id='label-'+key;
    heading.append(h3);
    if(!byCuisine)heading.append(el('span','month-year',year));
    heading.append(el('span','month-count',items.length+' 张'));
    const grid=el('div','grid');
    for (const item of items) grid.append(card(item));
    section.append(heading,grid);
    bins.append(section);
  }
  groupNav.replaceChildren(anchors);
  groups.replaceChildren(bins);
  groupNav.hidden=!visible.length;
  markGroup(groupNav.firstElementChild?.dataset.key);
  status.hidden=!words.length&&!selectedStatus;
  status.textContent=visible.length?'找到 '+visible.length+' 张照片':'没有符合条件的照片。试试其他筛选条件。';
  followGroups();
}
function addMeta(list,name,value) {
  if (!clean(value)) return;
  list.append(el('dt','',name),el('dd','',value));
}
function actualUrl(text) {
  try { const url=new URL(text); return url.protocol==='https:'||url.protocol==='http:' ? url.href : ''; }
  catch { return ''; }
}
function changePhoto(index) {
  if(index<0||index>=visible.length)return;
  activeIndex=index;
  const item=visible[index];
  const img=byId('large-img');
  img.src=item.full || item.thumb;
  img.alt=clean(item.note)||'用餐照片';
  const mark=byId('viewer-mark');
  mark.replaceChildren(el('span','stamp-city',locationText(item)),el('span','stamp-venue',venueText(item)));
  byId('viewer-count').textContent=(index+1)+' / '+visible.length;
  byId('viewer-date').textContent=calendarDate(item.taken)+' · '+item.taken.slice(11,19);
  byId('viewer-title').textContent=clean(item.note) || '用餐照片';
  byId('viewer-file').textContent=item.filename;
  const list=byId('viewer-meta');
  list.replaceChildren();
  addMeta(list,'菜系',cuisines[item.cuisine]);
  addMeta(list,'拍摄地点',locationText(item));
  addMeta(list,'餐厅',venueText(item).replace(/^餐厅 · /,''));
  if(item.venueAddress)addMeta(list,item.venueStatus==='confirmed'?'餐厅地址':'参考店址',item.venueAddress);
  byId('save-status').textContent='';
  addMeta(list,'画面品牌',clean(item.brand));
  const lat=Number(item.lat), lon=Number(item.lon);
  const coords=item.lat!=null && item.lon!=null && clean(item.lat)!=='' && clean(item.lon)!=='' && Number.isFinite(lat)&&Number.isFinite(lon)&&Math.abs(lat)<=90&&Math.abs(lon)<=180;
  if(coords)addMeta(list,'拍摄坐标',lat.toFixed(6)+', '+lon.toFixed(6));
  const evidence=byId('viewer-evidence');
  evidence.replaceChildren();
  const venueEvidence=clean(item.venueEvidence), brandEvidence=clean(item.brand_detail);
  if(venueEvidence)evidence.append(el('span','evidence-line',venueEvidence));
  if(brandEvidence && brandEvidence!==venueEvidence)evidence.append(el('span','evidence-line',brandEvidence));
  const url=actualUrl(clean(item.sourceUrl));
  if(url){const source=el('a','source-link','查看地点来源 ↗');source.href=url;source.target='_blank';source.rel='noopener noreferrer';evidence.append(source);}
  if(item.nearby?.length){
    const details=el('details','nearby'), sum=el('summary','','拍摄点附近的餐饮店');
    const rows=el('ul');
    for(const other of item.nearby){
      const li=el('li'), link=el('a','',other.name+' · '+other.metres+' 米');
      link.href=other.url;link.target='_blank';link.rel='noopener noreferrer';li.append(link);rows.append(li);
    }
    details.append(sum,rows);evidence.append(details);
  }
  const maps=byId('map');
  maps.hidden=!coords;
  if(coords)maps.href='https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(lat+','+lon);
  else maps.removeAttribute('href');
  byId('previous').disabled=index===0;
  byId('next').disabled=index===visible.length-1;
}
function openPhoto(button) {
  const photo=byPhoto.get(button.dataset.id);
  if(!photo)return;
  if (!visible.includes(photo)) { box.value='';byId('venue-filter').value='';render(); }
  previousFocus=button;
  changePhoto(visible.indexOf(photo));
  if (!viewer.open) viewer.showModal();
  document.body.classList.add('modal-open');
}
function closeViewer() { if(viewer.open)viewer.close(); }
async function saveCaptionedPhoto() {
  const item=visible[activeIndex], button=byId('save-photo'), message=byId('save-status');
  button.disabled=true;
  try {
    const photo=new Image();
    photo.src=item.full;
    await photo.decode();
    const canvas=document.createElement('canvas');
    canvas.width=photo.naturalWidth;
    canvas.height=photo.naturalHeight;
    const ctx=canvas.getContext('2d'), w=canvas.width, h=canvas.height;
    ctx.drawImage(photo,0,0);
    const pad=Math.round(w*.04), size=Math.max(12,Math.round(w*.044)), lineHeight=Math.ceil(size*1.3);
    ctx.font='600 '+size+'px system-ui, sans-serif';
    const lines=[];
    let line='';
    for(const ch of venueText(item)) {
      if(line && ctx.measureText(line+ch).width>w-2*pad) {lines.push(line);line='';}
      line+=ch;
    }
    if(line)lines.push(line);
    const top=h-pad*2-lineHeight*(lines.length+1);
    ctx.fillStyle='rgba(23,16,11,.86)';
    ctx.fillRect(0,top,w,h-top);
    ctx.textBaseline='top';
    ctx.fillStyle='#fff4d9';
    ctx.fillText(locationText(item),pad,top+pad,w-2*pad);
    ctx.fillStyle='#fff';
    lines.forEach((value,i)=>ctx.fillText(value,pad,top+pad+(i+1)*lineHeight));
    const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.93));
    if(!blob)throw new Error('Empty image');
    const link=document.createElement('a'), url=URL.createObjectURL(blob);
    link.download=item.filename+'-悉尼餐桌.jpg'; link.href=url;
    document.body.append(link); link.click(); link.remove();
    setTimeout(()=>URL.revokeObjectURL(url),60000);
  } catch {message.textContent='图片保存失败，请再试一次。';}
  finally {button.disabled=false;}
}
byId('save-photo').addEventListener('click',saveCaptionedPhoto);
for (const container of [cover,groups]) container.addEventListener('click',e=>{
  const button=e.target.closest('button[data-id]');
  if(button)openPhoto(button);
});
byId('previous').addEventListener('click',()=>changePhoto(activeIndex-1));
byId('next').addEventListener('click',()=>changePhoto(activeIndex+1));
byId('close').addEventListener('click',closeViewer);
viewer.addEventListener('close',()=>{
  document.body.classList.remove('modal-open');
  if(previousFocus?.isConnected)previousFocus.focus({preventScroll:true});
});
viewer.addEventListener('click',e=>{
  if (e.target!==viewer)return;
  const r=viewer.getBoundingClientRect();
  if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)closeViewer();
});
viewer.addEventListener('keydown',e=>{
  if(e.key==='ArrowLeft'){e.preventDefault();changePhoto(activeIndex-1);}
  if(e.key==='ArrowRight'){e.preventDefault();changePhoto(activeIndex+1);}
});
let timer=0;
box.addEventListener('input',()=>{clearTimeout(timer);timer=setTimeout(()=>render(box.value),110);});
byId('venue-filter').addEventListener('change',()=>render(box.value));
groupBy.addEventListener('change',()=>{
  history.replaceState(null,'','#archive');
  render(box.value);
});
byId('search-link').addEventListener('click',e=>{e.preventDefault();byId('archive').scrollIntoView();box.focus({preventScroll:true});});
groupNav.addEventListener('click',e=>{const a=e.target.closest('a');if(a)markGroup(a.dataset.key);});
function openLinkedGroup() {
  const hash=location.hash.slice(1);
  const match=/^(month|cuisine)-/.exec(hash);
  if(!match)return;
  if(groupBy.value!==match[1]) {
    groupBy.value=match[1];
    render(box.value);
  }
  requestAnimationFrame(()=>byId(hash)?.scrollIntoView({behavior:'instant'}));
}
window.addEventListener('hashchange',openLinkedGroup);
async function load() {
  try {
    const response=await fetch('./photos.json?v=cuisine1');
    if(!response.ok)throw new Error('collection unavailable');
    all=await response.json();
    if (!Array.isArray(all)||!all.length)throw new Error('empty collection');
    for(const item of all){item._search=searchText(item);byPhoto.set(item.id,item);}
    buildCover();render(box.value);
    openLinkedGroup();
  } catch {
    byId('collection-count').textContent='照片暂时无法载入';
    status.hidden=false;
    const retry=el('button','retry','重新载入照片');
    retry.onclick=load;
    status.replaceChildren(retry);
  }
}
load();
