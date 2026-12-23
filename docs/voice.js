function voiceRows(text){
 const words={'один':1,'одна':1,'одно':1,'два':2,'две':2,'три':3,'четыре':4,'пять':5,'десять':10,'двадцать':20,'тридцать':30,'сорок':40,'пятьдесят':50,'сто':100,'двести':200};
 text=text.toLowerCase().replace(/ё/g,'е');
 text=text.replace(/[а-я]+/g,w=>Object.hasOwn(words,w)?String(words[w]):w);
 text=text.replace(/(\d+)\s+я(?:йцо|йца|иц)(?=\s|[,;.]|$)/gu,'яйцо $1 шт');
 text=text.replace(/\b(20|30|40|50)\s+([1-9])\b/g,(_,a,b)=>String(Number(a)+Number(b)));
 const rows=[],pattern=/([^\d,;\n]+?)\s+(\d+(?:[.,]\d+)?)\s*(грамм[а-я]*|гр\.?|г(?=\s|[,;.]|$)|миллилитр[а-я]*|мл|штук[а-я]*|шт\.?)/giu;
 for(const m of text.matchAll(pattern)){const name=m[1].replace(/^\s*(?:и |добавь |я съела |съела |съел )/,'').trim();if(!name)continue;const unit=/^ш/.test(m[3])?'pc':/^м/.test(m[3])?'ml':'g';const tokens=name.split(/\s+/).filter(w=>w.length>2);const candidates=state.products.filter(p=>tokens.length&&tokens.every(w=>p.name.toLowerCase().replace(/ё/g,'е').includes(w)));rows.push({name,amount:Number(m[2].replace(',','.')),unit,id:candidates.length===1?candidates[0].id:'',candidateIds:candidates.map(p=>p.id)});}
 return rows;
}
function voiceEntry(){
 open('Записать '+draft.group.toLowerCase(),`<div id="voice-compose"><button id="voice-dictate" class="secondary voice-mic" type="button"><svg viewBox="0 0 24 24" width="23" height="23" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3M8 22h8"/></svg>Диктовать с клавиатуры</button><p class="hint">Кнопка откроет поле и клавиатуру. Чтобы начать диктовку, нажмите микрофон на клавиатуре iPhone.</p><label>Что вы съели?<textarea id="voice-text" rows="4" placeholder="Тортилья 44 грамма, яйцо 2 штуки, ветчина 30 граммов"></textarea></label><p id="voice-status" class="hint" role="status"></p><button id="voice-parse" class="primary" type="button">Проверить продукты и порции</button></div><div id="voice-review"></div>`);
 const form=$('voice-review'),status=$('voice-status'),text=$('voice-text');
 $('voice-dictate').onclick=()=>{text.focus();text.scrollIntoView({block:'nearest'});status.textContent='Нажмите микрофон на клавиатуре и назовите продукты с порциями. Можно также набрать текст.';};
 $('voice-parse').onclick=()=>{
  const rows=voiceRows(text.value);if(!rows.length){status.textContent='Не удалось выделить продукты. Укажите: «название 100 граммов» или «яйцо 2 штуки».';text.focus();return;}
  $('voice-compose').hidden=true;let applied=false;
  form.innerHTML=`<button id="voice-back" class="text-button" type="button">← Изменить текст</button><details class="voice-source"><summary>Продиктованная запись</summary><p>${esc(text.value)}</p></details><p class="hint">Выберите продукт в каждой строке и проверьте количество. Если найдено несколько вариантов, нужно выбрать один.</p>${rows.map((r,index)=>{const products=[...state.products].sort((a,b)=>Number(r.candidateIds.includes(b.id))-Number(r.candidateIds.includes(a.id)));return `<div class="ingredient"><label>${esc(r.name)}<select data-voice-product="${index}" aria-label="Продукт ${index+1}"><option value="">${r.candidateIds.length>1?'Найдено несколько — выберите продукт':'Выберите продукт из базы'}</option>${products.map(p=>`<option value="${esc(p.id)}" ${r.id===p.id?'selected':''}>${esc(p.name)}</option>`).join('')}</select></label><div class="row"><label>Количество<input data-voice-amount="${index}" type="number" min="0.01" max="50000" step="any" inputmode="decimal" value="${r.amount}"></label><label>Единица<select data-voice-unit="${index}">${Object.entries(unitNames).map(([u,n])=>`<option value="${u}" ${u===r.unit?'selected':''}>${n}</option>`).join('')}</select></label></div><p id="voice-row-error-${index}" class="voice-field-error" hidden></p></div>`;}).join('')}<p id="voice-error" class="voice-field-error" role="alert" hidden></p><button id="voice-apply" class="primary" type="button">Перенести в состав блюда</button><p class="hint">Пока ничего не записано в дневник. В составе можно уточнить категорию яйца, вид веса и добавить пропущенный продукт.</p>`;
  $('voice-back').onclick=()=>{form.innerHTML='';$('voice-compose').hidden=false;text.focus();};
  $('voice-apply').onclick=()=>{
   if(applied||!form.isConnected)return;
   const items=[];let firstInvalid=null;
   for(let i=0;i<rows.length;i++){
    const select=form.querySelector(`[data-voice-product="${i}"]`),input=form.querySelector(`[data-voice-amount="${i}"]`),p=state.products.find(p=>p.id===select.value),amount=numeric(input.value),error=$('voice-row-error-'+i);
    select.removeAttribute('aria-invalid');input.removeAttribute('aria-invalid');error.hidden=true;
    if(!p){select.setAttribute('aria-invalid','true');error.textContent='Выберите конкретный продукт из списка.';error.hidden=false;firstInvalid ||= select;}
    else if(!Number.isFinite(amount)||amount<=0||amount>50000){input.setAttribute('aria-invalid','true');error.textContent='Укажите количество больше нуля.';error.hidden=false;firstInvalid ||= input;}
    else items.push({...itemFrom(p),amount,unit:form.querySelector(`[data-voice-unit="${i}"]`).value});
   }
   if(firstInvalid){$('voice-error').hidden=false;$('voice-error').textContent='Проверьте выделенные поля. Перенос пока не выполнен.';firstInvalid.focus();firstInvalid.scrollIntoView({block:'center'});return;}
   applied=true;$('voice-apply').disabled=true;draft.items.push(...items);editMeal();
  };
 };
}
