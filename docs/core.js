(function(root){
'use strict';
const keys=['kcal','protein','fat','carbs'],clone=x=>JSON.parse(JSON.stringify(x));
const eggMass={C0:61.6,C1:52.8,C2:44,C3:35.2,CB:null,other:null};
function basis(text=''){if(/сыр/i.test(text))return 'raw';if(/сух/i.test(text))return 'dry';return 'ready';}
function kind(p){if(p.kind)return p.kind;if(/яйц|яйцо/i.test(p.name))return 'egg';if(/банан|яблок|груш|финик|орех/i.test(p.name))return 'piece';if(/рис|макарон|спагетти|гречк|орзо|фунчоз|круп|булгур|индейк.*филе|филе.*индейк/i.test(p.name))return 'stateful';return 'weight';}
function productNutrition(p){return p.nutrition||{unit:'g',per:100,values:Object.fromEntries(keys.map(k=>[k,p[k+'_100g']??null]))};}
function factor(i){
 const unit=i.unit||'g',amount=i.amount===undefined?i.grams:i.amount;
 if(!Number.isFinite(amount)||amount<=0)return {factor:null,reason:'Укажите '+(unit==='pc'?'количество':unit==='ml'?'объём':'вес')};
 const base=i.nutrientUnit||'g',per=i.nutrientPer||100;
 if(i.kind==='stateful'&&i.basis!==i.sourceBasis)return {factor:null,reason:'Нет КБЖУ для '+(i.basis==='dry'?'сухого':'готового')+' продукта'};
 // Existing v1 snapshots must keep their old weight-basis semantics.
 if(!i.kind&&i.basis!==i.sourceBasis)return {factor:null,reason:'Не совпадает вид веса'};
 if(unit===base)return {factor:amount/per,approximate:!!i.nutritionEstimated};
 let converted;
 if(unit==='pc'){
  let mass=i.kind==='egg'?(i.pieceMassOverride??eggMass[i.eggCategory||'C1']):i.pieceGrams;
  if(!Number.isFinite(mass)||mass<=0)return {factor:null,reason:'Нужен съедобный вес одной штуки'};
  if(base==='g')converted=amount*mass;
  else if(base==='ml'&&i.density>0)converted=amount*mass/i.density;
  else return {factor:null,reason:'Нет перевода штук в единицы этикетки'};
  return {factor:converted/per,approximate:!!i.nutritionEstimated || (i.kind==='egg'?!i.pieceMassOverride:!i.pieceWeightMeasured)};
 }
 if(unit==='ml'&&base==='g'&&i.density>0)converted=amount*i.density;
 else if(unit==='g'&&base==='ml'&&i.density>0)converted=amount/i.density;
 else if(base==='pc'&&unit==='g'&&i.pieceGrams>0)converted=amount/i.pieceGrams;
 else return {factor:null,reason:'Нужен перевод единиц; 1 мл не считается 1 г'};
 return {factor:converted/per,approximate:!!i.nutritionEstimated};
}
function summarize(items){
 const values=Object.fromEntries(keys.map(k=>[k,0])),known=Object.fromEntries(keys.map(k=>[k,0])),partial=Object.fromEntries(keys.map(k=>[k,false]));
 const missing=[];let approximate=false;
 for(const i of items){const f=factor(i);approximate ||= !!f.approximate;const fields=[];
  for(const k of keys){const v=i.values?.[k];if(f.factor===null||!Number.isFinite(v)||v<0){partial[k]=true;fields.push(k);}else {values[k]+=v*f.factor;known[k]++;}}
  if(fields.length)missing.push({name:i.name,fields,reason:f.reason||'Нет '+fields.map(k=>({kcal:'ккал',protein:'белков',fat:'жиров',carbs:'углеводов'}[k])).join(', ')});
 }
 for(const k of keys)if(items.length&&!known[k])values[k]=null;
 return {values,partial,missing,approximate};
}
function nutrition(items){return summarize(items).values;}
function totals(entries){return nutrition(entries.flatMap(e=>e.items));}
function addEntry(day,entry){day.accepted ||= [];if(day.entries.some(x=>x.id===entry.id)||day.accepted.includes(entry.id))return false;day.entries.push(clone(entry));day.accepted.push(entry.id);return true;}
function goalsForDate(state,date){const dates=Object.keys(state.goalHistory||{}).filter(d=>d<=date).sort();return clone(dates.length?state.goalHistory[dates.at(-1)]:state.defaults);}
function setGoals(state,date,goals,today){if(date<today)throw Error('Цели прошлых дней сохраняются');if(keys.some(k=>!Number.isFinite(goals[k])||goals[k]<=0))throw Error('Укажите положительные ориентиры');state.goalHistory ||= {'0000-01-01':clone(state.defaults)};state.goalHistory[date]=clone(goals);state.defaults=clone(goals);state.days[date].goals=clone(goals);}
function parseLabel(text){
 const anchor=text.search(/100\s*(?:г(?=\s|[,:;.]|$)|g\b|мл|ml\b)/i);
 if(anchor>=0){const start=text.toLowerCase().lastIndexOf('пищевая',anchor);text=text.slice(start>=0&&anchor-start<300?start:anchor,anchor+1800);}
 const out={kcal:null,protein:null,fat:null,carbs:null};
 const number='(\\d+(?:[.,]\\d+)?)';
 const labels={protein:'(?:бел(?:ок|ки|ка|ков)|protein)',fat:'(?:жир(?:ы|а|ов)?|fat)',carbs:'(?:углевод[а-я]*|carbohydrates|carbs)'};
 for(const [key,label] of Object.entries(labels)){
  // A comma and the unit may sit between a table heading and its value.
  // Never jump over another heading or take a percentage of dry matter.
  const m=text.match(new RegExp(label+'[ \\t]*(?:,[ \\t]*[гg])?[ \\t:;—–\\-»«=]*(?:\\n[ \\t]*)?'+number+'(?![\\d.,]|[ \\t]*%)','i'));
  if(m){const value=Number(m[1].replace(',','.'));if(value<=100)out[key]=value;}
 }
 // Paired energy values must follow the printed order of their units.
 const pair=text.match(/(\d+(?:[.,]\d+)?)\s*\/\s*(\d+(?:[.,]\d+)?)[^\d]{0,90}?(ккал|kcal|кдж|kj)\s*\/\s*(ккал|kcal|кдж|kj)/i);
 if(pair&&/^(?:ккал|kcal)$/i.test(pair[3])!==/^(?:ккал|kcal)$/i.test(pair[4]))out.kcal=Number((/^(?:ккал|kcal)$/i.test(pair[3])?pair[1]:pair[2]).replace(',','.'));
 if(out.kcal===null){const m=text.match(/(\d+(?:[.,]\d+)?)[ \t]+(?:ккал|kcal)/i);if(m)out.kcal=Number(m[1].replace(',','.'));}
 if(out.kcal===null){const m=text.match(/(?:калорийность|ккал|kcal)[ \t,:;—–\-]*(?:ккал[ \t,:;—–\-]*)?(?:\n[ \t]*)?(\d+(?:[.,]\d+)?)(?![\d.,]|\s*(?:г|g|мл|ml))/i);if(m)out.kcal=Number(m[1].replace(',','.'));}
 if(out.kcal>1000)out.kcal=null;
 // Obvious OCR inconsistencies stay blank for human review, never repaired by guessing.
 const macros=['protein','fat','carbs'];
 const mass=macros.reduce((n,k)=>n+(out[k]??0),0);
 const energy=(out.protein??0)*4+(out.fat??0)*9+(out.carbs??0)*4;
 if(mass>100||(out.kcal!==null&&energy>out.kcal*1.35+20))for(const k of macros)out[k]=null;
 return out;
}
const api={keys,clone,basis,kind,eggMass,productNutrition,factor,summarize,nutrition,totals,addEntry,goalsForDate,setGoals,parseLabel};root.Kbzhu=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);
