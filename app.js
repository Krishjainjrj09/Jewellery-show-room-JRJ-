/* ============================================================
   Jewellery Billing & Invoice - application logic
   ============================================================ */

// Storage adapter: uses window.storage when available (Claude artifacts),
// otherwise falls back to the browser's localStorage (normal use on the shop computer).
if (!window.storage) {
  window.storage = {
    async get(key){ const v = localStorage.getItem(key); if (v === null) throw new Error('not found'); return { key, value: v }; },
    async set(key, value){ localStorage.setItem(key, value); return { key, value }; },
    async delete(key){ localStorage.removeItem(key); return { key, deleted: true }; }
  };
}

const fmt = (n) => { n = Number(n)||0; return '₹' + (Math.round((n + Number.EPSILON) * 100) / 100).toLocaleString('en-IN', {minimumFractionDigits:2, maximumFractionDigits:2}); };
const todayISO = () => new Date().toISOString().slice(0,10);

let settings = {
  shopName: 'My Jewellery Showroom', tagline:'', proprietor:'', address:'',
  phone:'', cell:'', email:'', taxId:'',
  rateGold:0, rateSilver:0, ratePlatinum:0,
  cgst:0, sgst:0, igst:0,
  prefix:'', nextNo:1,
  terms:'Goods once sold will not be taken back.\nInterest will be charged @ 24% if not paid within 10 days.\nSubject to local Jurisdiction only.',
  itemNames:'Necklace\nChain\nRing\nBangle\nBracelet\nEarrings\nStuds\nNose Pin\nMangalsutra\nPendant\nLocket\nAnklet\nHaram\nVaddanam\nCoin'
};
let invoices = [];
let currentItems = [];
let editingInvoiceId = null;

function showToast(msg){
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.add('show');
  setTimeout(()=>t.classList.remove('show'), 2200);
}

async function downloadInvoicePdf(inv){
  const container = document.getElementById('invoice-print');
  container.innerHTML = invoiceHtml(inv);
  await new Promise(r=>setTimeout(r,60));
  try{
    const canvas = await html2canvas(container, {scale:2, backgroundColor:'#ffffff', useCORS:true});
    const imgData = canvas.toDataURL('image/png');
    const { jsPDF } = window.jspdf;
    const pdf = new jsPDF({orientation:'portrait', unit:'pt', format:'a4'});
    const pageWidth = pdf.internal.pageSize.getWidth();
    const pageHeight = pdf.internal.pageSize.getHeight();
    const imgWidth = pageWidth;
    const imgHeight = canvas.height * imgWidth / canvas.width;
    let heightLeft = imgHeight;
    let position = 0;
    pdf.addImage(imgData, 'PNG', 0, position, imgWidth, imgHeight);
    heightLeft -= pageHeight;
    while(heightLeft > 0){
      position = heightLeft - imgHeight;
      pdf.addPage();
      pdf.addImage(imgData, 'PNG', 0, position, imgWidth, imgHeight);
      heightLeft -= pageHeight;
    }
    pdf.save('Invoice-' + inv.no + '.pdf');
    showToast('Invoice PDF downloaded');
  }catch(e){
    showToast('Could not create PDF — check internet connection');
  }
}

async function loadData(){
  try{
    const s = await window.storage.get('jw_settings', false);
    if(s && s.value) settings = Object.assign(settings, JSON.parse(s.value));
  }catch(e){}
  try{
    const inv = await window.storage.get('jw_invoices', false);
    if(inv && inv.value) invoices = JSON.parse(inv.value);
  }catch(e){}
  applySettingsToUI();
  renderHistory();
}

async function persistSettings(){
  try{ await window.storage.set('jw_settings', JSON.stringify(settings), false); }
  catch(e){ showToast('Could not save settings'); }
}
async function persistInvoices(){
  try{ await window.storage.set('jw_invoices', JSON.stringify(invoices), false); }
  catch(e){ showToast('Could not save invoice'); }
}

function shopInitials(){
  return (settings.shopName||'JJ').trim().split(/\s+/).map(w=>w[0]).join('').slice(0,3).toUpperCase() || 'J';
}

function applySettingsToUI(){
  document.getElementById('headerShopName').textContent = settings.shopName || 'My Jewellery Showroom';
  document.getElementById('brandInitial').innerHTML = '<span>' + shopInitials() + '</span>';
  document.getElementById('setShopName').value = settings.shopName || '';
  document.getElementById('setTagline').value = settings.tagline || '';
  document.getElementById('setProprietor').value = settings.proprietor || '';
  document.getElementById('setPhone').value = settings.phone || '';
  document.getElementById('setCell').value = settings.cell || '';
  document.getElementById('setEmail').value = settings.email || '';
  document.getElementById('setAddress').value = settings.address || '';
  document.getElementById('setTaxId').value = settings.taxId || '';
  document.getElementById('rateGold').value = settings.rateGold || 0;
  document.getElementById('rateSilver').value = settings.rateSilver || 0;
  document.getElementById('ratePlatinum').value = settings.ratePlatinum || 0;
  document.getElementById('rateCgst').value = settings.cgst || 0;
  document.getElementById('rateSgst').value = settings.sgst || 0;
  document.getElementById('rateIgst').value = settings.igst || 0;
  document.getElementById('setPrefix').value = settings.prefix || '';
  document.getElementById('setNextNo').value = settings.nextNo || 1;
  document.getElementById('setTerms').value = settings.terms || '';
  document.getElementById('setItemNames').value = settings.itemNames || '';
  populateItemNamesList();
  document.getElementById('cgstPercent').value = settings.cgst || 0;
  document.getElementById('sgstPercent').value = settings.sgst || 0;
  document.getElementById('igstPercent').value = settings.igst || 0;
  document.getElementById('invDate').value = todayISO();
  autofillRate();
}

// ---------- Tabs ----------
function populateItemNamesList(){
  const dl = document.getElementById('itemNamesList');
  dl.innerHTML = '';
  (settings.itemNames || '').split('\n').map(s=>s.trim()).filter(Boolean).forEach(name=>{
    const opt = document.createElement('option');
    opt.value = name;
    dl.appendChild(opt);
  });
}
document.querySelectorAll('.tab-btn').forEach(btn=>{
  btn.addEventListener('click', ()=>{
    document.querySelectorAll('.tab-btn').forEach(b=>b.classList.remove('active'));
    btn.classList.add('active');
    ['billing','history','settings'].forEach(id=>{
      document.getElementById('tab-'+id).style.display = (id===btn.dataset.tab) ? 'block' : 'none';
    });
  });
});

// ---------- Item form ----------
const modeSelect = document.getElementById('itMode');
modeSelect.addEventListener('change', ()=>{
  document.getElementById('fields-weight').classList.toggle('active', modeSelect.value==='weight');
  document.getElementById('fields-fixed').classList.toggle('active', modeSelect.value==='fixed');
  updateLivePreview();
});
function autofillRate(){
  const m = document.getElementById('itMetal').value;
  const rateField = document.getElementById('itRate');
  if(m==='Gold') rateField.value = settings.rateGold || '';
  else if(m==='Silver') rateField.value = settings.rateSilver || '';
  else if(m==='Platinum') rateField.value = settings.ratePlatinum || '';
  else rateField.value = '';
  updateLivePreview();
}
document.getElementById('itMetal').addEventListener('change', autofillRate);
['itGrossWt','itNetWt','itMaking','itRate','itWastage','itFixedPrice','itQty'].forEach(id=>{
  document.getElementById(id).addEventListener('input', updateLivePreview);
  document.getElementById(id).addEventListener('change', updateLivePreview);
});

function computeAmount(item){
  const qty = Math.max(1, Number(item.qty)||1);
  if(item.mode==='fixed'){
    return (Number(item.fixedPrice)||0) * qty;
  }
  const netWt = Number(item.netWt)||0;
  const rate = Number(item.rate)||0;
  const metalValue = netWt * rate;
  const wastageAmt = metalValue * ((Number(item.wastagePct)||0)/100);
  const making = Number(item.making)||0;
  return (metalValue + wastageAmt + making) * qty;
}

function readItemForm(){
  return {
    desc: document.getElementById('itDesc').value.trim(),
    metal: document.getElementById('itMetal').value,
    hsn: document.getElementById('itHsn').value.trim(),
    purity: document.getElementById('itPurity').value.trim(),
    mode: document.getElementById('itMode').value,
    grossWt: document.getElementById('itGrossWt').value,
    netWt: document.getElementById('itNetWt').value,
    making: document.getElementById('itMaking').value,
    rate: document.getElementById('itRate').value,
    wastagePct: document.getElementById('itWastage').value,
    fixedPrice: document.getElementById('itFixedPrice').value,
    qty: document.getElementById('itQty').value || 1
  };
}

function updateLivePreview(){
  const item = readItemForm();
  const amt = computeAmount(item);
  document.getElementById('itemLivePreview').textContent = 'Amount: ' + fmt(amt);
}
updateLivePreview();

document.getElementById('addItemBtn').addEventListener('click', ()=>{
  const item = readItemForm();
  if(!item.desc){ showToast('Enter an item description'); document.getElementById('itDesc').focus(); return; }
  if(item.mode==='weight' && (!item.netWt || Number(item.netWt)<=0)){ showToast('Enter net weight'); document.getElementById('itNetWt').focus(); return; }
  if(item.mode==='weight' && (!item.rate || Number(item.rate)<=0)){ showToast('Enter rate per gram'); document.getElementById('itRate').focus(); return; }
  if(item.mode==='fixed' && (!item.fixedPrice || Number(item.fixedPrice)<=0)){ showToast('Enter fixed price'); document.getElementById('itFixedPrice').focus(); return; }
  if(item.mode==='weight' && !item.grossWt){ item.grossWt = item.netWt; }
  item.amount = computeAmount(item);
  item.id = 'it_' + Date.now() + '_' + Math.floor(Math.random()*1000);
  currentItems.push(item);
  renderItems();
  document.getElementById('itDesc').value='';
  document.getElementById('itHsn').value='';
  document.getElementById('itPurity').value='';
  document.getElementById('itGrossWt').value='';
  document.getElementById('itNetWt').value='';
  document.getElementById('itMaking').value=0;
  document.getElementById('itWastage').value=0;
  document.getElementById('itFixedPrice').value='';
  document.getElementById('itQty').value=1;
  autofillRate();
  document.getElementById('itDesc').focus();
});

function renderItems(){
  const body = document.getElementById('itemsBody');
  body.innerHTML = '';
  document.getElementById('itemsEmpty').style.display = currentItems.length ? 'none' : 'block';
  currentItems.forEach(item=>{
    const tr = document.createElement('tr');
    const grDisp = item.mode==='weight' ? (Number(item.grossWt)||0).toFixed(3) : '—';
    const netDisp = item.mode==='weight' ? (Number(item.netWt)||0).toFixed(3) : '—';
    const makingDisp = item.mode==='weight' ? fmt(item.making||0) : '—';
    const rateDisp = item.mode==='weight' ? fmt(item.rate) : fmt(item.fixedPrice);
    tr.innerHTML = `
      <td>${escapeHtml(item.desc)}<br><span class="pill pill-gold">${item.metal}</span></td>
      <td>${escapeHtml(item.hsn||'—')}</td>
      <td>${escapeHtml(item.purity||'—')}</td>
      <td class="num">${grDisp}</td>
      <td class="num">${netDisp}</td>
      <td class="num">${makingDisp}</td>
      <td class="num">${rateDisp}</td>
      <td class="num">${fmt(item.amount)}</td>
      <td><button class="btn btn-sm btn-ghost" data-remove="${item.id}">Remove</button></td>
    `;
    body.appendChild(tr);
  });
  body.querySelectorAll('[data-remove]').forEach(btn=>{
    btn.addEventListener('click', ()=>{
      currentItems = currentItems.filter(i=>i.id!==btn.dataset.remove);
      renderItems();
      updateTotals();
    });
  });
  updateTotals();
}

function escapeHtml(str){
  return String(str).replace(/[&<>"']/g, s=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[s]));
}

function calcTotals(){
  const subtotal = currentItems.reduce((s,i)=>s+i.amount,0);
  const discount = Number(document.getElementById('discount').value)||0;
  const cgstPercent = Number(document.getElementById('cgstPercent').value)||0;
  const sgstPercent = Number(document.getElementById('sgstPercent').value)||0;
  const igstPercent = Number(document.getElementById('igstPercent').value)||0;
  const taxable = Math.max(0, subtotal - discount);
  const cgstAmount = taxable * (cgstPercent/100);
  const sgstAmount = taxable * (sgstPercent/100);
  const igstAmount = taxable * (igstPercent/100);
  const taxAmount = cgstAmount + sgstAmount + igstAmount;
  const preRoundTotal = taxable + taxAmount;
  const total = Math.round(preRoundTotal);
  const roundOff = Number((total - preRoundTotal).toFixed(2));
  return {subtotal, discount, cgstPercent, sgstPercent, igstPercent, cgstAmount, sgstAmount, igstAmount, taxAmount, preRoundTotal, roundOff, total};
}

function updateTotals(){
  const t = calcTotals();
  document.getElementById('sumSubtotal').textContent = fmt(t.subtotal);
  document.getElementById('sumDiscount').textContent = '- ' + fmt(t.discount);
  document.getElementById('sumCgstLabel').textContent = 'CGST (' + t.cgstPercent + '%)';
  document.getElementById('sumCgst').textContent = fmt(t.cgstAmount);
  document.getElementById('sumSgstLabel').textContent = 'SGST (' + t.sgstPercent + '%)';
  document.getElementById('sumSgst').textContent = fmt(t.sgstAmount);
  document.getElementById('sumIgstLabel').textContent = 'IGST (' + t.igstPercent + '%)';
  document.getElementById('sumIgst').textContent = fmt(t.igstAmount);
  document.getElementById('sumRoundOff').textContent = (t.roundOff >= 0 ? '+ ' : '- ') + fmt(Math.abs(t.roundOff));
  document.getElementById('sumTotal').textContent = fmt(t.total);
}
document.getElementById('discount').addEventListener('input', updateTotals);
document.getElementById('cgstPercent').addEventListener('input', updateTotals);
document.getElementById('sgstPercent').addEventListener('input', updateTotals);
document.getElementById('igstPercent').addEventListener('input', updateTotals);

document.getElementById('clearBillBtn').addEventListener('click', ()=>{
  currentItems = [];
  editingInvoiceId = null;
  document.getElementById('custName').value='';
  document.getElementById('custPhone').value='';
  document.getElementById('custAddress').value='';
  document.getElementById('custGstin').value='';
  document.getElementById('discount').value=0;
  document.getElementById('cgstPercent').value = settings.cgst || 0;
  document.getElementById('sgstPercent').value = settings.sgst || 0;
  document.getElementById('igstPercent').value = settings.igst || 0;
  document.getElementById('invNotes').value='';
  document.getElementById('invDate').value = todayISO();
  renderItems();
  showToast('Bill cleared');
});

document.getElementById('saveInvoiceBtn').addEventListener('click', async ()=>{
  const name = document.getElementById('custName').value.trim();
  if(!name){ showToast('Enter customer name'); document.getElementById('custName').focus(); return; }
  if(currentItems.length===0){ showToast('Add at least one item'); return; }
  const t = calcTotals();
  const no = (settings.prefix ? settings.prefix + '-' : '') + (settings.nextNo || 1);
  const invoice = {
    id: 'inv_' + Date.now(),
    no,
    date: document.getElementById('invDate').value || todayISO(),
    customer: {
      name,
      phone: document.getElementById('custPhone').value.trim(),
      address: document.getElementById('custAddress').value.trim(),
      gstin: document.getElementById('custGstin') ? document.getElementById('custGstin').value.trim() : ''
    },
    items: currentItems.slice(),
    notes: document.getElementById('invNotes').value.trim(),
    subtotal: t.subtotal, discount: t.discount,
    cgstPercent: t.cgstPercent, sgstPercent: t.sgstPercent, igstPercent: t.igstPercent,
    cgstAmount: t.cgstAmount, sgstAmount: t.sgstAmount, igstAmount: t.igstAmount,
    taxAmount: t.taxAmount, preRoundTotal: t.preRoundTotal, roundOff: t.roundOff, total: t.total,
    terms: settings.terms || ''
  };
  invoices.unshift(invoice);
  settings.nextNo = (settings.nextNo||1) + 1;
  await persistInvoices();
  await persistSettings();
  applySettingsToUI();
  renderHistory();
  showToast('Invoice ' + no + ' saved');
  currentItems = [];
  renderItems();
  await downloadInvoicePdf(invoice);
});

// ---------- History ----------
function renderHistory(list){
  const data = list || invoices;
  const body = document.getElementById('historyBody');
  body.innerHTML = '';
  document.getElementById('historyEmpty').style.display = data.length ? 'none' : 'block';
  data.forEach(inv=>{
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>${inv.no}</td>
      <td>${inv.date}</td>
      <td>${escapeHtml(inv.customer.name)}${inv.customer.phone ? ' <span class="muted">('+escapeHtml(inv.customer.phone)+')</span>' : ''}</td>
      <td class="num">${fmt(inv.total)}</td>
      <td><button class="btn btn-sm" data-view="${inv.id}">View</button></td>
    `;
    body.appendChild(tr);
  });
  body.querySelectorAll('[data-view]').forEach(btn=>{
    btn.addEventListener('click', ()=>{
      const inv = invoices.find(i=>i.id===btn.dataset.view);
      if(inv) openInvoiceView(inv);
    });
  });
}
document.getElementById('historySearch').addEventListener('input', (e)=>{
  const q = e.target.value.trim().toLowerCase();
  if(!q){ renderHistory(); return; }
  const filtered = invoices.filter(inv =>
    inv.no.toLowerCase().includes(q) ||
    inv.customer.name.toLowerCase().includes(q) ||
    (inv.customer.phone||'').toLowerCase().includes(q)
  );
  renderHistory(filtered);
});

// ---------- Invoice view / print modal ----------
let activeViewInvoiceId = null;
function invoiceHtml(inv){
  const rows = inv.items.map((it,idx)=>{
    const grDisp = it.mode==='weight' ? (Number(it.grossWt)||0).toFixed(3) : '—';
    const netDisp = it.mode==='weight' ? (Number(it.netWt)||0).toFixed(3) : '—';
    const makingDisp = it.mode==='weight' ? fmt(it.making||0) : '—';
    const rateDisp = it.mode==='weight' ? fmt(it.rate) : (it.mode==='fixed' ? fmt(it.fixedPrice) : '—');
    return `<tr>
      <td>${idx+1}</td>
      <td>${escapeHtml(it.desc)}<br><span class="muted" style="font-size:10.5px;">${it.metal}</span></td>
      <td>${escapeHtml(it.hsn||'')}</td>
      <td>${escapeHtml(it.purity||'')}</td>
      <td class="num">${grDisp}</td>
      <td class="num">${netDisp}</td>
      <td class="num">${makingDisp}</td>
      <td class="num">${rateDisp}</td>
      <td class="num">${fmt(it.amount)}</td>
    </tr>`;
  }).join('');

  const termsLines = (inv.terms !== undefined ? inv.terms : settings.terms || '')
    .split('\n').map(l=>l.trim()).filter(Boolean)
    .map(l=>`<div>❖ ${escapeHtml(l)}</div>`).join('');

  return `
    <div class="paper">
      <div class="paper-toprow">
        <div>${settings.taxId ? 'GSTIN : ' + escapeHtml(settings.taxId) : ''}</div>
        <div style="text-align:right;">
          ${settings.phone ? 'Ph : '+escapeHtml(settings.phone)+'<br>' : ''}
          ${settings.cell ? 'Cell : '+escapeHtml(settings.cell) : ''}
        </div>
      </div>
      ${settings.tagline ? `<div class="paper-tagline">${escapeHtml(settings.tagline)}</div>` : ''}
      <div class="paper-taxinvoice">TAX INVOICE</div>
      <div class="paper-cashcredit">CASH/CREDIT/CARD</div>
      <div class="paper-shopblock">
        <div class="paper-diamond"><span>${shopInitials()}</span></div>
        <div class="paper-shopname">${escapeHtml((settings.shopName||'Jewellery Showroom').toUpperCase())}</div>
      </div>
      ${settings.address ? `<div class="paper-address">${escapeHtml(settings.address)}</div>` : ''}
      ${settings.email ? `<div class="paper-email">email : ${escapeHtml(settings.email)}</div>` : ''}
      ${settings.proprietor ? `<div class="paper-proprietor">Proprietor : ${escapeHtml(settings.proprietor)}</div>` : ''}

      <div class="paper-custrow">
        <div class="paper-custbox">
          <div>M/s. ${escapeHtml(inv.customer.name)}</div>
          <div>Address. ${escapeHtml(inv.customer.address||'')}</div>
          <div>Cell. ${escapeHtml(inv.customer.phone||'')}</div>
          <div>GSTIN. ${escapeHtml(inv.customer.gstin||'')}</div>
        </div>
        <div class="paper-metabox">
          <div>Date : ${inv.date}</div>
          <div>S. No. ${inv.no}</div>
        </div>
      </div>

      <table class="paper-table">
        <thead>
          <tr>
            <th>Sl.<br>No</th><th>Description of Goods</th><th>HSN<br>Code</th><th>Purity</th>
            <th class="num">Gr.Wt<br>Gms</th><th class="num">Net.Wt<br>Gms</th><th class="num">Making<br>Rs.</th><th class="num">Gram<br>Rate</th><th class="num">Amount<br>Rs.</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>

      <div class="paper-summary">
        <table>
          <tr><td>Total Amount before Tax</td><td class="num">${fmt(inv.subtotal - inv.discount)}</td></tr>
          ${inv.discount ? `<tr><td>Discount</td><td class="num">- ${fmt(inv.discount)}</td></tr>` : ''}
          <tr><td>CGST ${inv.cgstPercent || 0}%</td><td class="num">${fmt(inv.cgstAmount||0)}</td></tr>
          <tr><td>SGST ${inv.sgstPercent || 0}%</td><td class="num">${fmt(inv.sgstAmount||0)}</td></tr>
          <tr><td>IGST ${inv.igstPercent || 0}%</td><td class="num">${fmt(inv.igstAmount||0)}</td></tr>
          ${inv.roundOff ? `<tr><td>Round off</td><td class="num">${inv.roundOff >= 0 ? '+ ' : '- '}${fmt(Math.abs(inv.roundOff))}</td></tr>` : ''}
          <tr class="total"><td>Total Amount after Tax</td><td class="num">${fmt(inv.total)}</td></tr>
        </table>
      </div>

      <div class="paper-terms">
        ${termsLines}
      </div>

      <div class="paper-sign">
        <div>Receiver's Signature</div>
        <div>For ${escapeHtml((settings.shopName||'').toUpperCase())}<br><br>Signature</div>
      </div>
      ${inv.notes ? `<div style="margin-top:8px;font-size:11px;"><b>Notes:</b> ${escapeHtml(inv.notes)}</div>` : ''}
    </div>
  `;
}

function openInvoiceView(inv){
  activeViewInvoiceId = inv.id;
  document.getElementById('viewModalTitle').textContent = 'Invoice ' + inv.no;
  document.getElementById('viewModalBody').innerHTML = invoiceHtml(inv);
  document.getElementById('viewModal').classList.add('show');
}
document.getElementById('closeModal').addEventListener('click', ()=>{
  document.getElementById('viewModal').classList.remove('show');
});
document.getElementById('viewModal').addEventListener('click', (e)=>{
  if(e.target.id==='viewModal'||e.target.classList.contains('modal-backdrop')) document.getElementById('viewModal').classList.remove('show');
});
document.getElementById('printFromModal').addEventListener('click', async ()=>{
  const inv = invoices.find(i=>i.id===activeViewInvoiceId);
  if(!inv) return;
  await downloadInvoicePdf(inv);
});
document.getElementById('deleteFromModal').addEventListener('click', async ()=>{
  if(!activeViewInvoiceId) return;
  if(!confirm('Delete this invoice? This cannot be undone.')) return;
  invoices = invoices.filter(i=>i.id!==activeViewInvoiceId);
  await persistInvoices();
  renderHistory();
  document.getElementById('viewModal').classList.remove('show');
  showToast('Invoice deleted');
});

// ---------- Settings ----------
document.getElementById('saveSettingsBtn').addEventListener('click', async ()=>{
  settings.shopName = document.getElementById('setShopName').value.trim() || 'My Jewellery Showroom';
  settings.proprietor = document.getElementById('setProprietor').value.trim();
  settings.tagline = document.getElementById('setTagline').value.trim();
  settings.phone = document.getElementById('setPhone').value.trim();
  settings.cell = document.getElementById('setCell').value.trim();
  settings.email = document.getElementById('setEmail').value.trim();
  settings.address = document.getElementById('setAddress').value.trim();
  settings.taxId = document.getElementById('setTaxId').value.trim();
  settings.rateGold = Number(document.getElementById('rateGold').value)||0;
  settings.rateSilver = Number(document.getElementById('rateSilver').value)||0;
  settings.ratePlatinum = Number(document.getElementById('ratePlatinum').value)||0;
  settings.cgst = Number(document.getElementById('rateCgst').value)||0;
  settings.sgst = Number(document.getElementById('rateSgst').value)||0;
  settings.igst = Number(document.getElementById('rateIgst').value)||0;
  settings.prefix = document.getElementById('setPrefix').value.trim();
  settings.nextNo = Number(document.getElementById('setNextNo').value)||1;
  settings.terms = document.getElementById('setTerms').value;
  settings.itemNames = document.getElementById('setItemNames').value;
  await persistSettings();
  applySettingsToUI();
  updateTotals();
  showToast('Settings saved');
});

loadData();
