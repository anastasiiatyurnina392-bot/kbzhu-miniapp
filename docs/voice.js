function voiceRows(text){
 const words={'один':1,'одна':1,'одно':1,'два':2,'две':2,'три':3,'четыре':4,'пять':5,'десять':10,'двадцать':20,'тридцать':30,'сорок':40,'пятьдесят':50,'сто':100,'двести':200};
 text=text.toLowerCase().replace(/ё/g,'е');
 text=text.replace(/[а-я]+/g,w=>Object.hasOwn(words,w)?String(words[w]):w);
 text=text.replace(/(\d+)\s+я(?:йцо|йца|иц)(?=\s|[,;.]|$)/gu,'яйцо $1 шт');
 text=text.replace(/\b(20|30|40|50)\s+([1-9])\b/g,(_,a,b)=>String(Number(a)+Number(b)));
 const rows=[],pattern=/([^\d,;\n]+?)\s+(\d+(?:[.,]\d+)?)\s*(грамм[а-я]*|гр\.?|г(?=\s|[,;.]|$)|миллилитр[а-я]*|мл|штук[а-я]*|шт\.?)/giu;
 for(const m of text.matchAll(pattern)){const name=m[1].replace(/^\s*(?:и |добавь |я съела |съела |съел )/,'').trim();if(!name)continue;const unit=/^ш/.test(m[3])?'pc':/^м/.test(m[3])?'ml':'g';const tokens=name.split(/\s+/).filter(w=>w.length>2);const candidates=state.products.filter(p=>tokens.length&&tokens.every(w=>p.name.toLowerCase().replace(/ё/g,'е').includes(w)));rows.push({name,amount:Number(m[2].replace(',','.')),unit,id:candidates.length===1?candidates[0].id:''});}
 return rows;
}
function voiceEntry(){
 open('Записать '+draft.group.toLowerCase(),`<p class="hint">Нажмите поле ниже, затем микрофон на клавиатуре iPhone и назовите продукты и порции. Диктовка зависит от настроек iPhone. Можно написать текст вручную.</p><label>Что вы съели?<textarea id="voice-text" rows="5" placeholder="Тортилья 44 грамма, яйцо 2 штуки, ветчина 30 граммов"></textarea></label><p id="voice-status" class="hint" role="status"></p><button id="voice-parse" class="primary">Проверить продукты и порции</button><div id="voice-review"></div>`);
 const form=$('voice-review'),status=$('voice-status'),text=$('voice-text');
 $('voice-parse').onclick=()=>{const rows=voiceRows(text.value);if(!rows.length){status.textContent='Не удалось выделить продукты. Укажите: «название 100 граммов» или «яйцо 2 штуки». Неизвестное не добавлено.';return;}
 form.innerHTML=`<p class="notice">Проверьте каждую строку. Неоднозначный продукт выберите из своей базы. Категорию яйца и состояние продукта можно уточнить в составе.</p>${rows.map((r,index)=>`<div class="ingredient"><label>${esc(r.name)}<select data-voice-product="${index}"><option value="">Выберите продукт</option>${state.products.map(p=>`<option value="${esc(p.id)}" ${r.id===p.id?'selected':''}>${esc(p.name)}</option>`).join('')}</select></label><div class="row"><label>Количество<input data-voice-amount="${index}" type="number" min="0.01" step="any" value="${r.amount}"></label><label>Единица<select data-voice-unit="${index}">${Object.entries(unitNames).map(([u,n])=>`<option value="${u}" ${u===r.unit?'selected':''}>${n}</option>`).join('')}</select></label></div></div>`).join('')}<button id="voice-apply" class="primary">Перенести в состав блюда</button><p class="hint">Только распознанные строки показаны выше. Сверьте их с полным текстом; пропущенную еду можно добавить в составе.</p>`;
 $('voice-apply').onclick=()=>{const items=[];for(let i=0;i<rows.length;i++){const p=state.products.find(p=>p.id===document.querySelector(`[data-voice-product="${i}"]`).value),amount=numeric(document.querySelector(`[data-voice-amount="${i}"]`).value);if(!p||!Number.isFinite(amount)||amount<=0||amount>50000){toast('Выберите продукт и положительное количество в каждой строке');return;}items.push({...itemFrom(p),amount,unit:document.querySelector(`[data-voice-unit="${i}"]`).value});}draft.items.push(...items);editMeal();};
 };
}
