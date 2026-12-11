
const DB='rentalgames_local_v1', STORE='rentals', OPS='financeOps';
let db;
function openDB(){return new Promise((resolve,reject)=>{const req=indexedDB.open(DB,2);req.onupgradeneeded=()=>{const d=req.result;if(!d.objectStoreNames.contains(STORE)){const s=d.createObjectStore(STORE,{keyPath:'key'});s.createIndex('date','date');}if(!d.objectStoreNames.contains(OPS)){const o=d.createObjectStore(OPS,{keyPath:'id'});o.createIndex('date','date');}};req.onsuccess=()=>{db=req.result;resolve(db)};req.onerror=()=>reject(req.error)})}
function allOps(){return new Promise((resolve,reject)=>{const r=db.transaction(OPS).objectStore(OPS).getAll();r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)})}
function putOp(x){return new Promise((resolve,reject)=>{const tx=db.transaction(OPS,'readwrite');tx.objectStore(OPS).put(x);tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error)})}
function deleteOp(id){return new Promise((resolve,reject)=>{const tx=db.transaction(OPS,'readwrite');tx.objectStore(OPS).delete(id);tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error)})}
function putOps(items){return new Promise((resolve,reject)=>{if(!items.length)return resolve();const tx=db.transaction(OPS,'readwrite'),o=tx.objectStore(OPS);items.forEach(x=>o.put(x));tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error)})}
function all(){return new Promise((resolve,reject)=>{const r=db.transaction(STORE).objectStore(STORE).getAll();r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)})}
function putMany(items){return new Promise((resolve,reject)=>{const tx=db.transaction(STORE,'readwrite'),s=tx.objectStore(STORE);items.forEach(x=>s.put(x));tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error)})}
function clearAll(){return new Promise((resolve,reject)=>{const tx=db.transaction([STORE,OPS],'readwrite');tx.objectStore(STORE).clear();tx.objectStore(OPS).clear();tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error)})}
function norm(s){return String(s??'').trim().replace(/\s+/g,' ')}
function parseMinutes(s){let x=norm(s).replace(',','.');if(!/^\d+(?:\.\d+)?$/.test(x))return null;return Number(x)}
function parseDate(s){
 let v=norm(s),m;
 // RentalGames export: YYYY-MM-DD H:MM:SS or YYYY-MM-DD HH:MM:SS
 m=v.match(/^(\d{4})-(\d{1,2})-(\d{1,2})[ ,T]+(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
 if(m){let [,y,mo,d,h='0',mi='0',se='0']=m;let dt=new Date(+y,+mo-1,+d,+h,+mi,+se);if(dt.getFullYear()!=+y||dt.getMonth()!=+mo-1||dt.getDate()!=+d)return null;return dt.toISOString()}
 // Also accept DD.MM.YYYY, DD/MM/YYYY or DD-MM-YYYY
 m=v.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})(?:[ ,T]+(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/);
 if(!m)return null;let [,d,mo,y,h='0',mi='0',se='0']=m;let dt=new Date(+y,+mo-1,+d,+h,+mi,+se);if(dt.getFullYear()!=+y||dt.getMonth()!=+mo-1||dt.getDate()!=+d)return null;return dt.toISOString()
}
function parseRows(raw){
 let lines=raw.replace(/\r/g,'').split('\n').map(x=>x.trim()).filter(Boolean);
 // Support pasted TSV where each rental is four columns in one row or four lines.
 let groups=[];
 if(lines.some(x=>x.includes('\t'))){
   for(const line of lines){let c=line.split('\t').map(norm);if(c.length>=4)groups.push(c.slice(0,4));}
 } else {
   for(let i=0;i+3<lines.length;i+=4)groups.push(lines.slice(i,i+4));
 }
 let parsed=[],bad=[];
 groups.forEach((g,i)=>{const date=parseDate(g[0]),minutes=parseMinutes(g[1]),login=norm(g[2]),game=norm(g[3]);if(!date||minutes===null||!login||!game){bad.push(i+1);return}
 const key=[date,minutes,login.toLowerCase(),game.toLowerCase()].join('|');parsed.push({key,date,minutes,login,game,importedAt:new Date().toISOString()});});
 return {parsed,bad,total:groups.length,lines:lines.length};
}
function renderAnalytics(rows,ops){
 const sum=arr=>arr.reduce((v,x)=>v+(Number(x.minutes)||0),0);
 const total=sum(rows), games=new Set(rows.map(x=>x.game));
 document.getElementById('anRentals').textContent=rows.length.toLocaleString('ru-RU');
 document.getElementById('anMinutes').textContent=total.toLocaleString('ru-RU',{maximumFractionDigits:2});
 document.getElementById('anGross').textContent=rub(money(total));
 document.getElementById('anGames').textContent=games.size.toLocaleString('ru-RU');
 const aggregate=(keyFn)=>{const m=new Map();rows.forEach(x=>{const k=keyFn(x);if(!m.has(k))m.set(k,{name:k,count:0,minutes:0});const v=m.get(k);v.count++;v.minutes+=Number(x.minutes)||0;});return [...m.values()].map(v=>({...v,income:money(v.minutes)})).sort((a,b)=>b.income-a.income);};
 const monthRows=aggregate(x=>(x.date||'').slice(0,7)||'Без даты');
 const renderTable=(target,data,first='Период')=>{
  document.getElementById(target).innerHTML=data.length?'<div class="table-wrap"><table><thead><tr><th>'+first+'</th><th class="right">Аренд</th><th class="right">Минут</th><th class="right">Валовый доход</th></tr></thead><tbody>'+data.map(v=>`<tr><td>${escapeHtml(v.name)}</td><td class="right">${v.count.toLocaleString('ru-RU')}</td><td class="right">${v.minutes.toLocaleString('ru-RU',{maximumFractionDigits:2})}</td><td class="right">${rub(v.income)}</td></tr>`).join('')+'</tbody></table></div>':'<div class="empty">Нет данных.</div>';
 };
 renderTable('monthlyAnalytics',monthRows,'Месяц');
 renderTable('accountAnalytics',aggregate(x=>x.login),'Аккаунт');
 renderTable('gameAnalytics',aggregate(x=>x.game),'Игра');
 const steam=ops.filter(x=>x.type==='steam'),withdraw=ops.filter(x=>x.type==='withdrawal'),snap=ops.filter(x=>x.type==='snapshot');
 const steamUsd=steam.reduce((v,x)=>v+(Number(x.amountUsd)||0),0),steamMin=sum(steam);
 const withdrawRub=withdraw.reduce((v,x)=>v+(Number(x.amountRub)||0),0),withdrawMin=sum(withdraw);
 const cards=[
  ['Пополнения Steam',steam.length+' операций',steamUsd.toLocaleString('ru-RU',{minimumFractionDigits:2,maximumFractionDigits:2})+' $',steamMin.toLocaleString('ru-RU',{maximumFractionDigits:2})+' мин.'],
  ['Выводы на карту',withdraw.length+' операций',rub(withdrawRub)+' до комиссии',withdrawMin.toLocaleString('ru-RU',{maximumFractionDigits:2})+' мин. списано'],
  ['После комиссии 3%', '', rub(withdrawRub*.97), ''],
  ['Переносы на общий счёт', ops.filter(x=>x.type==='transfer').length+' операций', transferNet(ops).toLocaleString('ru-RU',{maximumFractionDigits:2})+' мин. зачислено', 'Удержание: '+transferFee(ops).toLocaleString('ru-RU',{maximumFractionDigits:2})+' мин.']
 ];
 document.getElementById('opsAnalytics').innerHTML='<div class="table-wrap"><table><thead><tr><th>Тип</th><th>Количество</th><th>Сумма</th><th>Минуты</th></tr></thead><tbody>'+cards.map(v=>'<tr>'+v.map((x,i)=>'<td'+(i?' class="right"':'')+'>'+x+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
 document.getElementById('balanceAnalytics').innerHTML=snap.length?'<div class="table-wrap"><table><thead><tr><th>Дата</th><th class="right">Остаток, мин.</th><th>Комментарий</th></tr></thead><tbody>'+snap.slice().sort((a,b)=>a.date.localeCompare(b.date)).map(x=>`<tr><td>${escapeHtml(x.date)}</td><td class="right">${Number((x.amountMinutes??x.minutes)||0).toLocaleString('ru-RU',{maximumFractionDigits:2})}</td><td>${escapeHtml(x.note||'—')}</td></tr>`).join('')+'</tbody></table></div>':'<div class="empty">Снимков пока нет.</div>';
}
async function refresh(){const a=await all();const ops=await allOps();const totalMin=a.reduce((s,x)=>s+(Number(x.minutes)||0),0);const earnedRub=totalMin*3.5/60;const accounts=[...new Set(a.map(x=>x.login))];renderFinance(a,ops);renderAnalytics(a,ops);document.getElementById('earned').textContent=earnedRub.toLocaleString('ru-RU',{minimumFractionDigits:2,maximumFractionDigits:2})+' ₽';document.getElementById('minutes').textContent=totalMin.toLocaleString('ru-RU',{maximumFractionDigits:2});document.getElementById('accounts').textContent=accounts.length;document.getElementById('countPill').textContent=a.length.toLocaleString('ru-RU')+' записей';document.getElementById('accountTotal').textContent=accounts.length+' аккаунтов';
 const ledger=calcLedger(ops),rgMin=ledger.balance;document.getElementById('rgMinutes').textContent=rgMin.toLocaleString('ru-RU',{maximumFractionDigits:2})+' мин.';document.getElementById('rgRub').textContent=money(rgMin).toLocaleString('ru-RU',{minimumFractionDigits:2,maximumFractionDigits:2})+' ₽';document.getElementById('rgBalanceCaption').textContent='Расчётный баланс по финансовым операциям · 3,50 ₽ / 60 мин.';
 const counts={};a.forEach(x=>counts[x.login]=(counts[x.login]||0)+1);const list=Object.entries(counts).sort((x,y)=>y[1]-x[1]);const html=list.length?list.map(([login,n])=>`<div class="account-item"><div class="account-name">${escapeHtml(login)}</div><div class="account-count">${n.toLocaleString('ru-RU')} <small>аренд</small></div></div>`).join(''):'<div class="empty">Пока нет записей.</div>';document.getElementById('accountTable').innerHTML=html;document.getElementById('dashboardAccounts').innerHTML=list.slice(0,3).map(([login,n])=>`<div class="account-item"><div class="account-name">${escapeHtml(login)}</div><div class="account-count">${n.toLocaleString('ru-RU')} <small>аренд</small></div></div>`).join('')||'<div class="empty">Пока нет записей.</div>';
 const sorted=[...a].sort((x,y)=>y.date.localeCompare(x.date));document.getElementById('rentalTable').innerHTML=sorted.length?'<table><thead><tr><th>Дата</th><th>Аккаунт / игра</th><th class="right">Мин.</th></tr></thead><tbody>'+sorted.slice(0,100).map(x=>`<tr><td>${new Date(x.date).toLocaleString('ru-RU',{dateStyle:'short',timeStyle:'short'})}</td><td>${escapeHtml(x.login)}<br><span class="muted">${escapeHtml(x.game)}</span></td><td class="right">${x.minutes}</td></tr>`).join('')+'</tbody></table>':'<div class="empty">Пока нет записей.</div>';document.getElementById('rentalCount').textContent=a.length;
}
function escapeHtml(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
document.getElementById('importBtn').onclick=async()=>{const status=document.getElementById('importStatus');try{const {parsed,bad,total,lines}=parseRows(document.getElementById('paste').value);if(!total){status.innerHTML='<span class="err">Не удалось распознать записи. Проверь формат вставки.</span>';return}const existing=new Set((await all()).map(x=>x.key));const fresh=parsed.filter(x=>!existing.has(x.key));const dup=parsed.length-fresh.length;if(fresh.length)await putMany(fresh);await refresh();status.innerHTML=`<span class="ok">Добавлено: ${fresh.length}. Дубликатов пропущено: ${dup}.</span>${bad.length?`<br><span class="err">Не распознано групп: ${bad.length} (номера: ${bad.join(', ')}).</span>`:''}<br><span class="muted">Всего групп: ${total}; строк после очистки: ${lines}.</span>`;}catch(e){status.innerHTML='<span class="err">Ошибка импорта: '+escapeHtml(e.message)+'</span>'}};
function showScreen(id){document.querySelectorAll('main > section.screen').forEach(x=>x.classList.toggle('active',x.id===id));document.querySelectorAll('.tab').forEach(x=>x.classList.toggle('active',x.dataset.tab===id));document.getElementById('import').classList.add('hidden');document.getElementById('backup').classList.add('hidden');document.getElementById('analytics').classList.add('hidden');document.getElementById('rentals').classList.add('hidden');}document.querySelectorAll('.tab').forEach(b=>b.onclick=()=>showScreen(b.dataset.tab));document.getElementById('settingsBtn').onclick=()=>{showScreen('settingsView');document.getElementById('import').classList.add('hidden');document.getElementById('backup').classList.add('hidden')};document.getElementById('goAccounts').onclick=()=>showScreen('accountsView');document.getElementById('showImport').onclick=()=>{showScreen('settingsView');document.getElementById('import').classList.remove('hidden');document.getElementById('backup').classList.add('hidden')};document.getElementById('showBackup').onclick=()=>{showScreen('settingsView');document.getElementById('backup').classList.remove('hidden');document.getElementById('import').classList.add('hidden')};
function rub(v){return Number(v||0).toLocaleString('ru-RU',{minimumFractionDigits:2,maximumFractionDigits:2})+' ₽'}
function money(n){return Number(n||0)*3.5/60}
function transferNet(ops){return ops.filter(o=>o.type==='transfer').reduce((n,o)=>n+(Number(o.minutes)||0),0)}
function transferFee(ops){return transferNet(ops)/0.9*0.1}
function calcLedger(ops){
 const events=ops.filter(o=>o.type==='transfer'||o.type==='steam'||o.type==='withdrawal').slice().sort((a,b)=>(a.date||'').localeCompare(b.date||'')||(a.createdAt||'').localeCompare(b.createdAt||''));
 let balance=0;events.forEach(o=>{if(o.type==='transfer')balance+=Number(o.minutes)||0;else balance-=Number(o.minutes)||0;});
 return {balance,credited:transferNet(ops),fee:transferFee(ops)};
}
function renderFinance(rentals,ops){
 const totalMinutes=rentals.reduce((n,x)=>n+(Number(x.minutes)||0),0),ledger=calcLedger(ops);
 const snapshots=ops.filter(o=>o.type==='snapshot').slice().sort((a,b)=>(b.date||'').localeCompare(a.date||''));
 const latest=snapshots[0],snapshot=latest?Number(latest.amountMinutes??latest.minutes)||0:null;
 document.getElementById('grossIncome').textContent=rub(money(totalMinutes));
 document.getElementById('usedMinutes').textContent=totalMinutes.toLocaleString('ru-RU',{maximumFractionDigits:2})+' мин.';
 document.getElementById('sharedBalance').textContent=ledger.balance.toLocaleString('ru-RU',{maximumFractionDigits:2})+' мин.';
 document.getElementById('snapshotBalance').textContent=snapshot===null?'Нет снимка':snapshot.toLocaleString('ru-RU',{maximumFractionDigits:2})+' мин.';
 document.getElementById('balanceDifference').textContent=snapshot===null?'—':(snapshot-ledger.balance).toLocaleString('ru-RU',{maximumFractionDigits:2})+' мин.';
 const names={transfer:'Перенос времени на счёт',steam:'Пополнение Steam',withdrawal:'Вывод на карту',snapshot:'Снимок баланса для сверки'};
 document.getElementById('financeTable').innerHTML=ops.length?'<table><thead><tr><th>Дата</th><th>Операция</th><th class="right">Сумма / минуты</th><th></th></tr></thead><tbody>'+ops.slice().sort((a,b)=>b.date.localeCompare(a.date)).map(o=>{
  let details='';const mins=(Number(o.minutes)||0).toLocaleString('ru-RU',{maximumFractionDigits:2});
  if(o.type==='snapshot') details=mins+' мин. · только сверка';
  else if(o.type==='transfer'){const gross=(Number(o.minutes)||0)/.9,fee=gross-(Number(o.minutes)||0);details='<strong>'+mins+' мин. зачислено</strong><br><span class="muted">До комиссии: '+gross.toLocaleString('ru-RU',{maximumFractionDigits:2})+' мин. · удержано: '+fee.toLocaleString('ru-RU',{maximumFractionDigits:2})+' мин.</span>';}
  else if(o.type==='steam') details=(o.amountUsd!=null?Number(o.amountUsd).toLocaleString('ru-RU',{minimumFractionDigits:2,maximumFractionDigits:2})+' $':'Старая запись')+'<br><span class="muted">Списано: '+mins+' мин. · '+rub(money(o.minutes))+'</span>';
  else details=(o.amountRub!=null?Number(o.amountRub).toLocaleString('ru-RU',{minimumFractionDigits:2,maximumFractionDigits:2})+' ₽ до комиссии':'Старая запись')+'<br><span class="muted">На карту после комиссии 3%: '+(o.amountRub!=null?rub(Number(o.amountRub)*.97):'—')+'</span><br><span class="muted">Списано: '+mins+' мин. · '+rub(money(o.minutes))+'</span>';
  return `<tr><td>${escapeHtml(o.date)}</td><td>${names[o.type]||o.type}${o.note?'<br><span class="muted">'+escapeHtml(o.note)+'</span>':''}</td><td class="right">${details}</td><td><button class="secondary delete-op" data-id="${escapeHtml(o.id)}" aria-label="Удалить операцию">Удалить</button></td></tr>`;
 }).join('')+'</tbody></table>':'<div class="empty">Операций пока нет.</div>';
 document.querySelectorAll('.delete-op').forEach(btn=>btn.onclick=async()=>{if(!confirm('Удалить эту финансовую операцию?'))return;await deleteOp(btn.dataset.id);await refresh();document.getElementById('financeStatus').innerHTML='<span class="ok">Операция удалена.</span>';});
}
function updateOpForm(){
 const type=document.getElementById('opType').value,isSnapshot=type==='snapshot',isWithdrawal=type==='withdrawal',isTransfer=type==='transfer';
 document.getElementById('usdField').classList.toggle('hidden',type!=='steam');
 document.getElementById('rubField').classList.toggle('hidden',!isWithdrawal);
 document.getElementById('minutesLabel').textContent=isSnapshot?'Фактический остаток по снимку, мин.':isTransfer?'Фактически зачислено на общий счёт после удержания 10%, мин.':'Списано с общего баланса, мин.';
 document.getElementById('minutesHelp').textContent=isTransfer?'Введи именно количество минут, которое поступило на общий счёт. Приложение отдельно рассчитает исходную сумму и удержание 10%.':isSnapshot?'Снимок используется только для сравнения с расчётным балансом и не изменяет его.':'';
 document.getElementById('opUsd').required=type==='steam';document.getElementById('opRub').required=isWithdrawal;
 document.getElementById('opMinutes').placeholder=isSnapshot?'Например, 69940.52':isTransfer?'Например, 900':'Например, 1200';
}
document.getElementById('opType').onchange=updateOpForm;document.getElementById('opDate').value=new Date().toISOString().slice(0,10);updateOpForm();
document.getElementById('saveOp').onclick=async()=>{
 const type=document.getElementById('opType').value,date=document.getElementById('opDate').value,amountUsd=Number(document.getElementById('opUsd').value),amountRub=Number(document.getElementById('opRub').value),minutes=Number(document.getElementById('opMinutes').value),note=norm(document.getElementById('opNote').value),status=document.getElementById('financeStatus');
 if(!date||!Number.isFinite(minutes)||minutes<=0||(type==='steam'&&(!Number.isFinite(amountUsd)||amountUsd<=0))||(type==='withdrawal'&&(!Number.isFinite(amountRub)||amountRub<=0))){status.innerHTML='<span class="err">Укажи дату, количество минут и сумму операции в нужной валюте.</span>';return;}
 const op={id:crypto.randomUUID(),type,date,minutes,note,createdAt:new Date().toISOString()};
 if(type==='snapshot')op.amountMinutes=minutes;else if(type==='steam')op.amountUsd=amountUsd;else if(type==='withdrawal')op.amountRub=amountRub;
 await putOp(op);document.getElementById('opUsd').value='';document.getElementById('opRub').value='';document.getElementById('opMinutes').value='';document.getElementById('opNote').value='';status.innerHTML='<span class="ok">Операция сохранена.</span>';await refresh();
};
document.getElementById('exportBtn').onclick=async()=>{const data=await all(),ops=await allOps();const blob=new Blob([JSON.stringify({version:2,exportedAt:new Date().toISOString(),rentals:data,financeOps:ops},null,2)],{type:'application/json'});const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='rentalgames-backup.json';a.click();URL.revokeObjectURL(a.href);document.getElementById('backupStatus').textContent='Резервная копия подготовлена.'};
document.getElementById('restoreFile').onchange=async e=>{const f=e.target.files[0];if(!f)return;try{const obj=JSON.parse(await f.text());if(!Array.isArray(obj.rentals))throw Error('Неверный формат файла');await clearAll();await putMany(obj.rentals);await putOps(Array.isArray(obj.financeOps)?obj.financeOps:[]);await refresh();document.getElementById('backupStatus').textContent='Копия восстановлена.'}catch(err){document.getElementById('backupStatus').textContent='Ошибка: '+err.message}};
openDB().then(refresh).catch(e=>alert('Не удалось открыть локальную базу: '+e.message));
if('serviceWorker' in navigator && location.protocol.startsWith('http'))navigator.serviceWorker.register('./sw.js').catch(()=>{});
