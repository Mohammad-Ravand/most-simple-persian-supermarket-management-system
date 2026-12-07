import './style.css';

const $ = (s, el=document) => el.querySelector(s);
const money = n => new Intl.NumberFormat('fa-IR').format(Number(n||0)) + ' تومان';
const date = d => d ? new Date(d+'T00:00:00').toLocaleDateString('fa-IR') : '—';
const api = async (url, opts={}) => {
  const r = await fetch('/api/'+url, {headers:{'Content-Type':'application/json'}, ...opts});
  const data = await r.json();
  if(!r.ok) throw new Error(data.error || 'خطا در ارتباط با سرور');
  return data;
};
const state = {page:'dashboard', suppliers:[], products:[], invoiceItems:[], draftItems:[]};

$('#app').innerHTML = `
<div class="shell">
  <aside class="sidebar">
    <div class="brand"><div class="brand-icon">م</div><div><b>مدیریت بازار</b><small>پنل فروشگاه شما</small></div></div>
    <div class="nav-label">منوی اصلی</div>
    <nav id="nav">
      <button data-page="dashboard" class="active"><span>⌂</span> نمای کلی</button>
      <button data-page="invoices"><span>▤</span> فاکتورهای خرید</button>
      <button data-page="products"><span>▦</span> محصولات و جستجو</button>
      <button data-page="suppliers"><span>♙</span> تأمین‌کنندگان</button>
      <button data-page="drafts"><span>◷</span> سفارش‌های پیشنهادی</button>
      <button data-page="returns"><span>↶</span> مرجوعی کالا</button>
      <button data-page="expiring"><span>◷</span> تاریخ انقضا</button>
      <button data-page="inventory"><span>▥</span> موجودی انبار</button>
    </nav>
    <div class="sidebar-foot"><span class="online-dot"></span> نسخه محلی · اطلاعات روی همین دستگاه</div>
  </aside>
  <main class="main">
    <header class="topbar"><div><div class="eyebrow">مدیریت روزانه فروشگاه</div><h1 id="page-title">نمای کلی</h1></div><div class="top-actions"><span class="today" id="today"></span><button class="primary" id="quick-invoice">＋ ثبت فاکتور خرید</button></div></header>
    <section id="content" class="content"></section>
  </main>
</div>
<div id="modal-root"></div><div id="toast" class="toast"></div>`;

$('#today').textContent = new Date().toLocaleDateString('fa-IR',{weekday:'long',year:'numeric',month:'long',day:'numeric'});
function toast(msg){const t=$('#toast');t.textContent=msg;t.classList.add('show');setTimeout(()=>t.classList.remove('show'),2600)}
function modal(title, body, onSave, saveText='ذخیره'){
  $('#modal-root').innerHTML=`<div class="overlay"><div class="modal"><div class="modal-head"><h2>${title}</h2><button class="icon-btn" id="close-modal">×</button></div><form id="modal-form">${body}<div class="modal-actions"><button type="button" class="secondary" id="cancel-modal">انصراف</button><button class="primary">${saveText}</button></div></form></div></div>`;
  $('#close-modal').onclick=$('#cancel-modal').onclick=()=>$('#modal-root').innerHTML='';
  $('#modal-form').onsubmit=async e=>{e.preventDefault();try{await onSave(new FormData(e.currentTarget));$('#modal-root').innerHTML='';toast('با موفقیت ثبت شد');render()}catch(err){toast(err.message)}};
}
const field=(label,name,type='text',extra='')=>`<label class="field"><span>${label}</span><input name="${name}" type="${type}" ${extra}></label>`;
const select=(label,name,options)=>`<label class="field"><span>${label}</span><select name="${name}" required>${options}</select></label>`;
function table(headers, rows, empty='موردی برای نمایش وجود ندارد'){return `<div class="table-wrap"><table><thead><tr>${headers.map(h=>`<th>${h}</th>`).join('')}</tr></thead><tbody>${rows||`<tr><td colspan="${headers.length}" class="empty">${empty}</td></tr>`}</tbody></table></div>`}
function stat(label,value,icon,sub=''){return `<div class="stat-card"><div class="stat-top"><span>${label}</span><i>${icon}</i></div><strong>${value}</strong><small>${sub}</small></div>`}
function pageHeader(title,desc,action=''){return `<div class="section-head"><div><h2>${title}</h2><p>${desc}</p></div>${action}</div>`}
async function loadBase(){[state.suppliers,state.products]=await Promise.all([api('suppliers'),api('products')]);}
async function render(){
  const p=state.page; const titles={dashboard:'نمای کلی',invoices:'فاکتورهای خرید',products:'محصولات و جستجو',suppliers:'تأمین‌کنندگان',drafts:'سفارش‌های پیشنهادی',returns:'مرجوعی کالا',expiring:'تاریخ انقضا',inventory:'موجودی انبار'};
  $('#page-title').textContent=titles[p];
  $('#nav').querySelectorAll('button').forEach(b=>b.classList.toggle('active',b.dataset.page===p));
  const c=$('#content'); c.innerHTML='<div class="loading">در حال دریافت اطلاعات…</div>';
  try {
    if(p==='dashboard'){
      const d=await api('dashboard');
      c.innerHTML=`<div class="welcome"><div><span class="welcome-tag">خوش آمدید</span><h2>امروز فروشگاه را مرتب و تحت کنترل نگه دارید.</h2><p>وضعیت خریدها، موجودی و بدهی تأمین‌کنندگان را یک‌جا ببینید.</p></div><div class="welcome-mark">✦</div></div>
      <div class="stats">${stat('تعداد محصولات',d.products,'▦','محصول ثبت‌شده')}${stat('موجودی کل',money(d.stock),'▥','تعداد واحد کالا')}${stat('بدهی تأمین‌کنندگان',money(d.debt),'◷','مانده پرداخت‌نشده')}${stat('هشدار انقضا',d.expiring.length,'!','در ۶۰ روز آینده')}</div>
      <div class="grid-two"><div class="panel"><div class="panel-title"><div><h3>فاکتورهای اخیر</h3><p>آخرین خریدهای ثبت‌شده</p></div><button class="text-btn" data-go="invoices">مشاهده همه ←</button></div>${table(['شماره فاکتور','تأمین‌کننده','تاریخ','مبلغ'],d.recent_invoices.map(x=>`<tr><td class="mono">${x.invoice_no}</td><td>${x.supplier}</td><td>${date(x.invoice_date)}</td><td>${money(x.total)}</td></tr>`).join(''))}</div>
      <div class="panel"><div class="panel-title"><div><h3>نیازمند توجه</h3><p>کالاهای کم‌موجودی</p></div><button class="text-btn" data-go="inventory">انبار ←</button></div>${d.low_stock.length?d.low_stock.map(x=>`<div class="alert-row"><div class="product-avatar">${x.name.slice(0,1)}</div><div class="grow"><b>${x.name}</b><small>${x.brand||'بدون برند'}</small></div><span class="pill danger">${x.stock} عدد</span></div>`).join(''):'<div class="empty-block">موجودی کالاها مناسب است.</div>'}</div></div>`;
    }
    if(p==='suppliers'){
      const rows=await api('suppliers');
      c.innerHTML=pageHeader('تأمین‌کنندگان','اطلاعات کارخانه‌ها، عمده‌فروشان و فروشندگان','<button class="primary" id="add-supplier">＋ تأمین‌کننده جدید</button>')+table(['نام','نام کسب‌وکار','موبایل','مجموع خرید','پرداخت‌شده','مانده بدهی'],rows.map(x=>`<tr><td><b>${x.name}</b></td><td>${x.business_name||'—'}</td><td>${x.mobile||'—'}</td><td>${money(x.purchases)}</td><td>${money(x.paid)}</td><td><span class="pill ${x.debt?'warning':'success'}">${money(x.debt)}</span></td></tr>`).join(''));
      $('#add-supplier').onclick=()=>modal('ثبت تأمین‌کننده',field('نام و نام خانوادگی','name')+field('نام کسب‌وکار / کارخانه','business_name')+field('شماره موبایل','mobile','tel')+field('تلفن ثابت','phone','tel')+'<label class="field"><span>یادداشت</span><textarea name="notes"></textarea></label>',async f=>api('suppliers',{method:'POST',body:JSON.stringify(Object.fromEntries(f))}));
    }
    if(p==='products'){
      c.innerHTML=pageHeader('محصولات','جستجوی سریع و مشاهده قیمت و سابقه خرید','<button class="primary" id="add-product">＋ محصول جدید</button>')+`<div class="searchbar"><span>⌕</span><input id="product-search" placeholder="نام محصول، برند یا بارکد را جستجو کنید…"></div><div id="product-results"></div>`;
      async function search(){const rows=await api('products?q='+encodeURIComponent($('#product-search').value));$('#product-results').innerHTML=table(['محصول','برند','قیمت خرید آخر','قیمت فروش','موجودی','جزئیات'],rows.map(x=>`<tr><td><b>${x.name}</b></td><td>${x.brand||'—'}</td><td>${money(x.buy_price)}</td><td>${money(x.selling_price)}</td><td><span class="pill ${x.stock<=x.min_stock?'danger':'success'}">${x.stock}</span></td><td><button class="text-btn" data-product="${x.id}">مشاهده سابقه ←</button></td></tr>`).join(''))}
      $('#product-search').oninput=search; await search();
      $('#add-product').onclick=()=>modal('ثبت محصول',field('نام محصول','name')+field('برند','brand')+field('بارکد','barcode')+field('دسته‌بندی','category')+field('واحد','unit')+field('قیمت فروش (تومان)','selling_price','number','min="0"')+field('حداقل موجودی','min_stock','number','min="0"'),async f=>api('products',{method:'POST',body:JSON.stringify(Object.fromEntries(f))}));
      $('#product-results').onclick=async e=>{const b=e.target.closest('[data-product]');if(!b)return;const x=await api('products/'+b.dataset.product);modal('سابقه محصول: '+x.name,`<div class="detail-grid"><div><small>قیمت فروش</small><b>${money(x.selling_price)}</b></div><div><small>برند</small><b>${x.brand||'—'}</b></div></div><h3 class="subheading">سری‌های موجودی و تأمین‌کنندگان</h3>${table(['تأمین‌کننده','فاکتور','قیمت خرید','موجودی','انقضا'],x.batches.map(b=>`<tr><td>${b.supplier}</td><td>${b.invoice_no}</td><td>${money(b.buy_price)}</td><td>${b.quantity_remaining}</td><td>${date(b.expiry_date)}</td></tr>`).join(''))}<h3 class="subheading">سابقه خرید</h3>${table(['فاکتور','تأمین‌کننده','تاریخ','تعداد','قیمت خرید'],x.history.map(h=>`<tr><td>${h.invoice_no}</td><td>${h.supplier}</td><td>${date(h.invoice_date)}</td><td>${h.quantity}</td><td>${money(h.buy_price)}</td></tr>`).join(''))}`,async()=>{});
    }}
    if(p==='invoices'){
      const rows=await api('invoices');
      c.innerHTML=pageHeader('فاکتورهای خرید','ثبت خریدها، پرداخت مرحله‌ای و پیگیری مانده حساب','<button class="primary" id="add-invoice">＋ ثبت فاکتور</button>')+`<div class="searchbar"><span>⌕</span><input id="invoice-search" placeholder="جستجوی شماره فاکتور یا تأمین‌کننده…"></div><div id="invoice-results"></div>`;
      const draw=arr=>$('#invoice-results').innerHTML=table(['شماره','تأمین‌کننده','تاریخ','مبلغ کل','پرداخت‌شده','مانده',''],arr.map(x=>`<tr><td class="mono">${x.invoice_no}</td><td>${x.supplier}</td><td>${date(x.invoice_date)}</td><td>${money(x.total)}</td><td>${money(x.paid)}</td><td><span class="pill ${x.remaining?'warning':'success'}">${money(x.remaining)}</span></td><td><button class="text-btn" data-invoice="${x.id}">جزئیات / پرداخت</button></td></tr>`).join(''));
      draw(rows);$('#invoice-search').oninput=()=>draw(rows.filter(x=>(x.invoice_no+x.supplier).includes($('#invoice-search').value)));
      $('#add-invoice').onclick=async()=>{await loadBase();state.invoiceItems=[{product_id:'',new_name:'',quantity:1,buy_price:0,sell_price:0,expiry_date:''}];invoiceModal()};
      $('#invoice-results').onclick=async e=>{const b=e.target.closest('[data-invoice]');if(!b)return;const x=await api('invoices/'+b.dataset.invoice);modal('فاکتور '+x.invoice_no,`<div class="detail-grid"><div><small>تأمین‌کننده</small><b>${x.supplier}</b></div><div><small>تاریخ</small><b>${date(x.invoice_date)}</b></div><div><small>مبلغ کل</small><b>${money(x.total)}</b></div><div><small>پرداخت‌شده</small><b>${money(x.balance.paid)}</b></div><div><small>مانده</small><b class="red">${money(x.balance.remaining)}</b></div></div><h3 class="subheading">اقلام فاکتور</h3>${table(['محصول','تعداد','خرید','فروش','انقضا'],x.items.map(i=>`<tr><td>${i.name}</td><td>${i.quantity}</td><td>${money(i.buy_price)}</td><td>${money(i.sell_price)}</td><td>${date(i.expiry_date)}</td></tr>`).join(''))}<h3 class="subheading">سوابق پرداخت</h3>${table(['تاریخ','مبلغ','یادداشت'],x.payments.map(v=>`<tr><td>${date(v.paid_at)}</td><td>${money(v.amount)}</td><td>${v.note||'—'}</td></tr>`).join(''))}${x.balance.remaining?`<div class="payment-box"><b>ثبت پرداخت جدید</b>${field('مبلغ پرداخت (تومان)','amount','number','min="1" max="'+x.balance.remaining+'" required')}${field('تاریخ پرداخت','paid_at','date','value="'+new Date().toISOString().slice(0,10)+'"')}${field('یادداشت','note')}</div>`:''}`,async f=>{if(x.balance.remaining){await api('payments',{method:'POST',body:JSON.stringify({invoice_id:x.id,amount:f.get('amount'),paid_at:f.get('paid_at'),note:f.get('note')})})}else{}},'ثبت پرداخت');};
    }
    if(p==='drafts'){
      const rows=await api('drafts');
      c.innerHTML=pageHeader('سفارش‌های پیشنهادی','درخواست یا پیشنهاد خرید؛ بدون تغییر در موجودی انبار','<button class="primary" id="add-draft">＋ سفارش جدید</button>')+table(['شماره','نام شخص','موبایل','تأمین‌کننده','تاریخ','وضعیت'],rows.map(x=>`<tr><td>${x.order_no}</td><td>${x.person_name||'—'}</td><td>${x.mobile||'—'}</td><td>${x.supplier||'بازدیدکننده'}</td><td>${date(x.order_date)}</td><td><span class="pill neutral">${x.status}</span></td></tr>`).join(''));
      $('#add-draft').onclick=async()=>{await loadBase();state.draftItems=[{product_name:'',quantity:1,proposed_price:0}];draftModal()};
    }
    if(p==='returns'){
      const rows=await api('returns'); const batches=await api('batches');
      c.innerHTML=pageHeader('مرجوعی کالا','ثبت کالای برگشتی به کارخانه یا عمده‌فروش','<button class="primary" id="add-return">＋ ثبت مرجوعی</button>')+table(['شماره','محصول','تأمین‌کننده','تعداد','ارزش','تاریخ','دلیل'],rows.map(x=>`<tr><td>${x.return_no}</td><td>${x.product}</td><td>${x.supplier}</td><td>${x.quantity}</td><td>${money(x.amount)}</td><td>${date(x.return_date)}</td><td>${x.reason||'—'}</td></tr>`).join(''));
      $('#add-return').onclick=()=>modal('ثبت مرجوعی',select('سری کالا / محصول','batch_id',batches.map(b=>`<option value="${b.id}">${b.name} — ${b.supplier} (موجودی: ${b.quantity_remaining})</option>`).join(''))+field('تعداد مرجوعی','quantity','number','min="1" required')+field('تاریخ','return_date','date','value="'+new Date().toISOString().slice(0,10)+'"')+field('دلیل','reason'),async f=>api('returns',{method:'POST',body:JSON.stringify(Object.fromEntries(f))}));
    }
    if(p==='expiring'){
      c.innerHTML=pageHeader('تاریخ انقضا','کالاهایی که به‌زودی منقضی می‌شوند','')+`<div class="filter-row"><button class="filter active" data-days="30">۳۰ روز آینده</button><button class="filter" data-days="60">۶۰ روز آینده</button><button class="filter" data-days="90">۳ ماه آینده</button><button class="filter" data-days="180">۶ ماه آینده</button><button class="filter" data-days="365">یک سال آینده</button></div><div id="expiry-results"></div>`;
      async function expiry(days=60){const rows=await api('expiring?days='+days);$('#expiry-results').innerHTML=table(['محصول','تأمین‌کننده','فاکتور','تعداد باقی‌مانده','تاریخ انقضا','وضعیت'],rows.map(x=>`<tr><td><b>${x.name}</b><small class="block-muted">${x.brand||''}</small></td><td>${x.supplier}</td><td>${x.invoice_no}</td><td>${x.quantity_remaining}</td><td>${date(x.expiry_date)}</td><td><span class="pill ${x.days_left<0?'danger':x.days_left<=30?'warning':'neutral'}">${x.days_left<0?'منقضی شده':x.days_left+' روز باقی‌مانده'}</span></td></tr>`).join(''))}
      await expiry();$('.filter-row').onclick=e=>{const b=e.target.closest('[data-days]');if(!b)return;$('.filter.active')?.classList.remove('active');b.classList.add('active');expiry(b.dataset.days)};
    }
    if(p==='inventory'){
      const rows=await api('batches');
      c.innerHTML=pageHeader('موجودی انبار','موجودی به تفکیک سری خرید و تأمین‌کننده','')+table(['محصول','برند','تأمین‌کننده','فاکتور','تعداد باقی‌مانده','قیمت خرید','انقضا'],rows.map(x=>`<tr><td><b>${x.name}</b></td><td>${x.brand||'—'}</td><td>${x.supplier}</td><td>${x.invoice_no}</td><td><span class="pill success">${x.quantity_remaining}</span></td><td>${money(x.buy_price)}</td><td>${date(x.expiry_date)}</td></tr>`).join(''));
    }
  }catch(e){
    c.innerHTML=`<div class="error-panel"><b>خطا در دریافت اطلاعات</b><p>${e.message}</p><small>مطمئن شوید سرور PHP در حال اجراست.</small></div>`
  }
}
function invoiceModal(){
  const supplierOptions=state.suppliers.map(s=>`<option value="${s.id}">${s.name}${s.business_name?' — '+s.business_name:''}</option>`).join('');
  const itemRows=state.invoiceItems.map((it,i)=>`<div class="invoice-line"><div class="line-top"><b>کالای ${i+1}</b>${state.invoiceItems.length>1?`<button type="button" class="remove-line" data-remove="${i}">حذف</button>`:''}</div><div class="form-grid"><label class="field span-2"><span>انتخاب محصول (یا نام جدید)</span><select data-key="product_id" data-i="${i}"><option value="">محصول جدید…</option>${state.products.map(p=>`<option value="${p.id}" ${String(it.product_id)===String(p.id)?'selected':''}>${p.name} — ${p.brand||''}</option>`).join('')}</select></label>${!it.product_id?`<label class="field span-2"><span>نام محصول جدید</span><input data-key="new_name" data-i="${i}" value="${it.new_name||''}" required></label><label class="field"><span>برند</span><input data-key="brand" data-i="${i}" value="${it.brand||''}"></label>`:''}<label class="field"><span>تعداد</span><input type="number" min="1" data-key="quantity" data-i="${i}" value="${it.quantity}"></label><label class="field"><span>قیمت خرید</span><input type="number" min="0" data-key="buy_price" data-i="${i}" value="${it.buy_price}"></label><label class="field"><span>قیمت فروش</span><input type="number" min="0" data-key="sell_price" data-i="${i}" value="${it.sell_price}"></label><label class="field"><span>تاریخ انقضا</span><input type="date" data-key="expiry_date" data-i="${i}" value="${it.expiry_date||''}"></label></div></div>`).join('');
  modal('ثبت فاکتور خرید',`${select('تأمین‌کننده','supplier_id',supplierOptions)}${field('تاریخ فاکتور','invoice_date','date','value="'+new Date().toISOString().slice(0,10)+'"')}<div class="subheading-row"><h3>اقلام فاکتور</h3><button type="button" class="text-btn" id="add-invoice-line">＋ افزودن کالا</button></div><div id="invoice-lines">${itemRows}</div>${field('پرداخت اولیه (تومان)','initial_payment','number','min="0" value="0"')}<label class="field"><span>یادداشت</span><textarea name="notes"></textarea></label>`,async f=>{const data={supplier_id:f.get('supplier_id'),invoice_date:f.get('invoice_date'),initial_payment:f.get('initial_payment'),notes:f.get('notes'),items:state.invoiceItems};await api('invoices',{method:'POST',body:JSON.stringify(data)})},'ثبت فاکتور');
  $('#add-invoice-line').onclick=()=>{readInvoiceLines();state.invoiceItems.push({product_id:'',new_name:'',quantity:1,buy_price:0,sell_price:0,expiry_date:''});invoiceModal()};
  $('#invoice-lines').onchange=e=>{const el=e.target.closest('[data-key]');if(!el)return;state.invoiceItems[+el.dataset.i][el.dataset.key]=el.value;if(el.dataset.key==='product_id')invoiceModal()};
  $('#invoice-lines').oninput=e=>{const el=e.target.closest('[data-key]');if(el)state.invoiceItems[+el.dataset.i][el.dataset.key]=el.value};
  $('#invoice-lines').onclick=e=>{const b=e.target.closest('[data-remove]');if(!b)return;readInvoiceLines();state.invoiceItems.splice(+b.dataset.remove,1);invoiceModal()};
  function readInvoiceLines(){document.querySelectorAll('#invoice-lines [data-key]').forEach(el=>state.invoiceItems[+el.dataset.i][el.dataset.key]=el.value)}
}
function draftModal(){
  const lines=state.draftItems.map((it,i)=>`<div class="invoice-line"><div class="form-grid"><label class="field span-2"><span>نام محصول</span><input data-dkey="product_name" data-i="${i}" value="${it.product_name}"></label><label class="field"><span>تعداد</span><input type="number" min="1" data-dkey="quantity" data-i="${i}" value="${it.quantity}"></label><label class="field"><span>قیمت پیشنهادی</span><input type="number" min="0" data-dkey="proposed_price" data-i="${i}" value="${it.proposed_price}"></label></div></div>`).join('');
  modal('ثبت سفارش پیشنهادی',field('نام شخص / بازدیدکننده','person_name')+field('شماره موبایل','mobile','tel')+select('تأمین‌کننده (اختیاری)','supplier_id','<option value="">بازدیدکننده / نامشخص</option>'+state.suppliers.map(s=>`<option value="${s.id}">${s.name}</option>`).join(''))+field('تاریخ','order_date','date','value="'+new Date().toISOString().slice(0,10)+'"')+`<div class="subheading-row"><h3>محصولات درخواستی</h3><button type="button" class="text-btn" id="add-draft-line">＋ افزودن کالا</button></div><div id="draft-lines">${lines}</div><label class="field"><span>یادداشت</span><textarea name="notes"></textarea></label>`,async f=>{const data=Object.fromEntries(f);data.items=state.draftItems;await api('drafts',{method:'POST',body:JSON.stringify(data)})});
  $('#add-draft-line').onclick=()=>{read();state.draftItems.push({product_name:'',quantity:1,proposed_price:0});draftModal()};
  $('#draft-lines').oninput=e=>{const el=e.target.closest('[data-dkey]');if(el)state.draftItems[+el.dataset.i][el.dataset.dkey]=el.value};
  function read(){document.querySelectorAll('#draft-lines [data-dkey]').forEach(el=>state.draftItems[+el.dataset.i][el.dataset.dkey]=el.value)}
}
$('#nav').onclick=e=>{const b=e.target.closest('[data-page]');if(!b)return;state.page=b.dataset.page;render()};
$('#content').onclick=e=>{const b=e.target.closest('[data-go]');if(b){state.page=b.dataset.go;render()}};
$('#quick-invoice').onclick=async()=>{state.page='invoices';await render();$('#add-invoice')?.click()};
render();
