/* Local file transfer only. No upload endpoint, analytics or remote diary storage. */
function exportData(){
 const file=new Blob([JSON.stringify({format:'kbzhu-backup-v1',state},null,2)],{type:'application/json'}),url=URL.createObjectURL(file),a=document.createElement('a');
 a.href=url;a.download='Мой-рацион-'+today()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function checkedData(raw){
 const id=x=>typeof x==='string'&&/^[a-zA-Z0-9_-]{1,100}$/.test(x);
 const record=x=>x&&typeof x==='object'&&!Array.isArray(x);
 const safe=x=>{if(!x||typeof x!=='object')return;for(const [k,v]of Object.entries(x)){if(['__proto__','constructor','prototype'].includes(k))throw Error('Недопустимый формат файла');safe(v);}};safe(raw);
 const name=x=>typeof x==='string'&&x.trim().length>0&&x.length<=300;
 const values=v=>record(v)&&K.keys.every(k=>v[k]===null||(Number.isFinite(v[k])&&v[k]>=0&&v[k]<=10000));
 const goals=g=>values(g)&&K.keys.every(k=>g[k]>0);
 const products=p=>Array.isArray(p)&&p.length>0&&p.length<=1000&&p.every(x=>id(x.id)&&name(x.name)&&values(K.productNutrition(x).values)&&['g','ml','pc'].includes(K.productNutrition(x).unit)&&Number.isFinite(K.productNutrition(x).per)&&K.productNutrition(x).per>0)&&new Set(p.map(x=>x.id)).size===p.length;
 const templates=t=>Array.isArray(t)&&t.length<=300&&t.every(x=>id(x.id)&&name(x.name)&&groups.includes(x.group)&&((Array.isArray(x.productIds)&&x.productIds.every(id))||(Array.isArray(x.items)&&x.items.every(i=>id(i.productId)&&name(i.name)&&values(i.values)))));
 if(raw?.format==='kbzhu-products-v1'&&products(raw.products)&&templates(raw.templates||[])&&(!raw.defaults||goals(raw.defaults)))return {kind:'products',data:raw};
 const s=raw?.state;
 if(raw?.format!=='kbzhu-backup-v1'||s?.version!==2||!products(s.products)||!templates(s.templates)||!goals(s.defaults)||!record(s.days))throw Error('Файл не является базой или резервной копией «Моего рациона»');
 if(Object.keys(s.days).length>4000)throw Error('Слишком большой дневник');
 for(const [date,d]of Object.entries(s.days)){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!goals(d.goals)||!Array.isArray(d.entries)||d.entries.length>200||!d.entries.every(e=>id(e.id)&&name(e.name)&&groups.includes(e.group)&&Array.isArray(e.items)&&e.items.length<=100&&e.items.every(i=>id(i.productId)&&name(i.name)&&values(i.values))))throw Error('В дневнике есть повреждённые записи');
 }
 if(s.goalHistory&&(!record(s.goalHistory)||!Object.entries(s.goalHistory).every(([d,g])=>/^\d{4}-\d{2}-\d{2}$/.test(d)&&goals(g))))throw Error('Повреждены дневные ориентиры');
 return {kind:'backup',data:s};
}
function importData(){
 open('Мои данные',`<p class="hint">Выберите JSON-файл базы или резервную копию. Файл читается только на этом устройстве и не отправляется на сайт.</p><input id="import-file" type="file" accept=".json,application/json"><div id="import-review" role="status"></div>`);
 $('import-file').onchange=async()=>{const file=$('import-file').files[0],review=$('import-review');if(!file)return;if(file.size>2*1024*1024){review.textContent='Выберите файл до 2 МБ';return;}
 try{const candidate=checkedData(JSON.parse(await file.text()));if(!review.isConnected)return;
  const backup=candidate.kind==='backup',p=backup?candidate.data.products:candidate.data.products;
  review.innerHTML=`<p class="notice">${p.length} продуктов. ${backup?'Будут восстановлены продукты, шаблоны и весь дневник из файла. Текущие данные этого устройства будут заменены.':'Продукты будут добавлены по своим кодам, совпадающие — обновлены. Шаблоны и ориентиры из файла также загрузятся. Записанная еда останется прежней.'}</p><button id="import-confirm" class="primary">${backup?'Заменить данные этой копией':'Загрузить мою базу'}</button>`;
  $('import-confirm').onclick=()=>{let next;
   if(backup)next=enrich(K.clone(candidate.data));
   else {next=K.clone(state);if(candidate.data.templates?.length)next.templates=next.templates.filter(t=>!(t.id==='demo-breakfast'&&t.name==='Пример завтрака'&&!t.items)&&!(t.id==='demo-snack'&&t.name==='Пример перекуса'&&!t.items));for(const product of p){const index=next.products.findIndex(x=>x.id===product.id);if(index>=0)next.products[index]=K.clone(product);else next.products.push(K.clone(product));}for(const template of candidate.data.templates||[]){const index=next.templates.findIndex(x=>x.id===template.id);if(index>=0)next.templates[index]=K.clone(template);else next.templates.push(K.clone(template));}if(candidate.data.defaults)K.setGoals(next,today(),candidate.data.defaults,today());next=enrich(next);}
   next.publicSetupComplete=true;if(persist(next)){$('sheet').close();render();toast('Данные сохранены на этом устройстве');}
  };
 }catch(e){review.textContent=e instanceof SyntaxError?'Файл не прочитан: нужен корректный JSON. Прежние данные сохранены.':e.message;}
 };
}
