var $ = function(id){ return document.getElementById(id); };

function kanvas(file, lebarMaks){
  return createImageBitmap(file).then(function(img){
    var s = lebarMaks ? Math.min(1, lebarMaks / img.width) : 1;
    var c = document.createElement('canvas');
    c.width = Math.round(img.width * s);
    c.height = Math.round(img.height * s);
    var x = c.getContext('2d');
    x.fillStyle = '#fff';
    x.fillRect(0, 0, c.width, c.height);
    x.drawImage(img, 0, 0, c.width, c.height);
    return c;
  });
}
function keBlob(c, tipe, q){
  return new Promise(function(ok){ c.toBlob(ok, tipe, q); });
}
function simpan(blob, nama){
  var a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = nama;
  a.textContent = 'Unduh ' + nama + ' (' + Math.ceil(blob.size / 1024) + ' KB)';
  if (!/zip$/.test(nama)) hasilFile.push({nama:nama, blob:blob});
  $('hasil').appendChild(a);
}
function pdf(doc, nama){
  return doc.save().then(function(b){ simpan(new Blob([b], {type:'application/pdf'}), nama); });
}
function dasar(f){ return f.name.replace(/\.[^.]+$/, ''); }
function urut(list, fn){
  return list.reduce(function(p, f){ return p.then(function(){ return fn(f); }); }, Promise.resolve());
}

/* DAFTAR ALAT: mau tambah fitur, tambah satu blok di sini */
var ALAT = [
 {nama:'Kompres gambar', ket:'Perkecil ukuran foto. Hasilnya JPG.', terima:'image/*',
  opsi:'Kualitas (kiri = paling kecil)<input id="q" type="range" min="0.2" max="0.9" step="0.1" value="0.6"/>Lebar maksimal (piksel)<input id="w" type="number" value="1920"/>',
  jalan:function(files){ return urut(files, function(f){
    return kanvas(f, +$('w').value).then(function(c){ return keBlob(c, 'image/jpeg', +$('q').value); })
      .then(function(b){ simpan(b, dasar(f) + '-kecil.jpg'); });
  });}},
 {nama:'Ubah format gambar', ket:'Ganti ke JPG, PNG, atau WEBP.', terima:'image/*',
  opsi:'Format tujuan<select id="fmt"><option value="jpeg">JPG</option><option value="png">PNG</option><option value="webp">WEBP</option></select>',
  jalan:function(files){ var t = $('fmt').value; return urut(files, function(f){
    return kanvas(f).then(function(c){ return keBlob(c, 'image/' + t, 0.92); })
      .then(function(b){ simpan(b, dasar(f) + '.' + b.type.split('/')[1]); });
  });}},
 {nama:'Gambar ke PDF', ket:'Pilih beberapa foto, jadi satu PDF.', terima:'image/*', opsi:'',
  jalan:function(files){ return PDFLib.PDFDocument.create().then(function(doc){
    return urut(files, function(f){
      return kanvas(f, 2000).then(function(c){ return keBlob(c, 'image/jpeg', 0.85); })
        .then(function(b){ return b.arrayBuffer(); })
        .then(function(buf){ return doc.embedJpg(buf); })
        .then(function(g){ doc.addPage([g.width, g.height]).drawImage(g, {x:0, y:0, width:g.width, height:g.height}); });
    }).then(function(){ return pdf(doc, 'gambar.pdf'); });
  });}},
 {nama:'Gabung PDF', ket:'Pilih minimal dua PDF. Urutannya mengikuti daftar file terpilih.', terima:'application/pdf', opsi:'',
  jalan:function(files){ return PDFLib.PDFDocument.create().then(function(doc){
    return urut(files, function(f){
      return f.arrayBuffer().then(function(buf){ return PDFLib.PDFDocument.load(buf); })
        .then(function(src){ return doc.copyPages(src, src.getPageIndices()); })
        .then(function(hal){ hal.forEach(function(h){ doc.addPage(h); }); });
    }).then(function(){ return pdf(doc, 'gabungan.pdf'); });
  });}},
 {nama:'Ambil halaman PDF', ket:'Ambil sebagian halaman dari satu PDF.', terima:'application/pdf',
  opsi:'Dari halaman<input id="a" type="number" min="1" value="1"/>Sampai halaman<input id="z" type="number" min="1" value="1"/>',
  jalan:function(files){ return files[0].arrayBuffer().then(function(buf){ return PDFLib.PDFDocument.load(buf); }).then(function(src){
    var a = +$('a').value, z = +$('z').value, idx = [];
    if (a < 1 || z < a || z > src.getPageCount()) throw new Error('Nomor halaman harus antara 1 dan ' + src.getPageCount());
    for (var i = a; i <= z; i++) idx.push(i - 1);
    return PDFLib.PDFDocument.create().then(function(doc){
      return doc.copyPages(src, idx).then(function(hal){
        hal.forEach(function(h){ doc.addPage(h); });
        return pdf(doc, dasar(files[0]) + '-halaman.pdf');
      });
    });
  });}}
];

function tiapHalaman(f, fn, nama){
  return f.arrayBuffer().then(function(b){ return PDFLib.PDFDocument.load(b); })
    .then(function(d){ return Promise.resolve(fn(d)).then(function(){ return pdf(d, dasar(f) + nama); }); });
}
ALAT.push(
 {nama:'Putar PDF', ket:'Putar semua halaman.', terima:'application/pdf',
  opsi:'Putar<select id="r"><option value="90">90 derajat</option><option value="180">180 derajat</option><option value="270">270 derajat</option></select>',
  jalan:function(x){ return tiapHalaman(x[0], function(d){ d.getPages().forEach(function(p){ p.setRotation(PDFLib.degrees((p.getRotation().angle + +$('r').value) % 360)); }); }, '-putar.pdf'); }},
 {nama:'Hapus halaman PDF', ket:'Buang halaman yang tidak dipakai.', terima:'application/pdf',
  opsi:'Nomor halaman, pisahkan dengan koma<input id="h" type="text" placeholder="2,5"/>',
  jalan:function(x){ return tiapHalaman(x[0], function(d){
    var n = d.getPageCount();
    var h = Array.from(new Set($('h').value.split(',').map(Number))).sort(function(a,b){ return b-a; });
    if (h.some(function(i){ return !Number.isInteger(i) || i < 1 || i > n; }) || h.length >= n) throw new Error('Periksa nomor halaman. PDF ini punya ' + n + ' halaman dan minimal satu harus tersisa.');
    h.forEach(function(i){ d.removePage(i - 1); });
  }, '-hapus.pdf'); }},
 {nama:'Nomor halaman PDF', ket:'Tambah nomor di bawah tiap halaman tegak.', terima:'application/pdf', opsi:'',
  jalan:function(x){ return tiapHalaman(x[0], function(d){ d.getPages().forEach(function(p, i){ p.drawText(String(i + 1), {x:p.getWidth() / 2, y:20, size:12}); }); }, '-nomor.pdf'); }}
);

ALAT.push({nama:'PDF ke JPG', ket:'Ubah tiap halaman PDF jadi gambar JPG.', terima:'application/pdf', opsi:'',
  jalan:function(x){
    pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
    return x[0].arrayBuffer().then(function(b){ return pdfjsLib.getDocument({data:b}).promise; }).then(function(d){
      var no = Array.from({length:d.numPages}, function(_, i){ return i + 1; });
      return urut(no, function(n){ return d.getPage(n).then(function(p){
        var v = p.getViewport({scale:2}), c = document.createElement('canvas');
        c.width = v.width; c.height = v.height;
        return p.render({canvasContext:c.getContext('2d'), viewport:v}).promise
          .then(function(){ return keBlob(c, 'image/jpeg', 0.9); })
          .then(function(j){ simpan(j, dasar(x[0]) + '-' + n + '.jpg'); });
      }); });
    });
  }});

/* KONVERTER: semua diproses di browser */
var LIB = {};
function muat(url){
  if (!LIB[url]) LIB[url] = new Promise(function(ok, gagal){
    var s = document.createElement('script');
    s.src = url; s.onload = ok;
    s.onerror = function(){ delete LIB[url]; s.remove(); gagal(new Error('Gagal memuat pustaka, cek internet.')); };
    document.body.appendChild(s);
  });
  return LIB[url];
}
var ZIPLIB = 'https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js';
var JENIS = {
  gambar: {ext:/\.(jpe?g|jfif|jfi|png|webp|bmp|gif|avif|hei[cf])$/i, ke:['JPG','PNG','WEBP','PDF']},
  pdf: {ext:/\.pdf$/i, ke:['JPG','PNG','WEBP','TXT']},
  word: {ext:/\.docx$/i, ke:['TXT','HTML']},
  tabel: {ext:/\.(xlsx|xls|ods|csv)$/i, ke:['CSV','JSON','HTML','XLSX']},
  teks: {ext:/\.txt$/i, ke:['PDF']},
  arsip: {ext:/\.zip$/i, ke:['EKSTRAK']}
};
function jenis(f){ return Object.keys(JENIS).filter(function(k){ return JENIS[k].ext.test(f.name); })[0]; }
function teksKe(isi, nama, tipe){ simpan(new Blob([isi], {type:(tipe || 'text/plain') + ';charset=utf-8'}), nama); }

async function gambarKe(f, ke){
  var sumber = f;
  if (/\.hei[cf]$/i.test(f.name)) {
    await muat('https://cdn.jsdelivr.net/npm/heic2any@0.0.4/dist/heic2any.min.js');
    sumber = await heic2any({blob:f, toType:'image/png'});
    if (Array.isArray(sumber)) sumber = sumber[0];
  }
  var c = await kanvas(sumber);
  return keBlob(c, 'image/' + (ke === 'JPG' ? 'jpeg' : ke.toLowerCase()), 0.92);
}
async function teksKePdf(f){
  var d = await PDFLib.PDFDocument.create(), font = await d.embedFont(PDFLib.StandardFonts.Helvetica);
  var boleh = new Set(font.getCharacterSet()), baris = [];
  (await f.text()).replace(/\t/g, '    ').split(/\r?\n/).forEach(function(t){
    var s = Array.from(t).map(function(h){ return boleh.has(h.codePointAt(0)) ? h : '?'; }).join(''), x = '';
    Array.from(s).forEach(function(h){
      if (font.widthOfTextAtSize(x + h, 11) > 495) {
        var i = x.lastIndexOf(' ');
        if (i > 0) { baris.push(x.slice(0, i)); x = x.slice(i + 1); } else { baris.push(x); x = ''; }
      }
      x += h;
    });
    baris.push(x);
  });
  var p, y = 0;
  baris.forEach(function(t){
    if (y < 50) { p = d.addPage([595, 842]); y = 792; }
    p.drawText(t, {x:50, y:y, size:11, font:font}); y -= 15;
  });
  return pdf(d, dasar(f) + '.pdf');
}
async function ubah(f, ke){
  var j = jenis(f), n = dasar(f);
  if (j === 'gambar') return simpan(await gambarKe(f, ke), n + '.' + ke.toLowerCase());
  if (j === 'teks') return teksKePdf(f);
  if (j === 'pdf') {
    var d = await bukaPdf(f), semua = '';
    for (var i = 1; i <= d.numPages; i++) {
      if (ke === 'TXT') {
        var isi = await (await d.getPage(i)).getTextContent();
        semua += isi.items.map(function(x){ return x.str + (x.hasEOL ? '\n' : ''); }).join('') + '\n\n';
      } else {
        var c = await gambarHalaman(d, i, 150 / 72);
        simpan(await keBlob(c, 'image/' + (ke === 'JPG' ? 'jpeg' : ke.toLowerCase()), 0.92), n + '-' + i + '.' + ke.toLowerCase());
      }
    }
    if (ke === 'TXT') {
      if (!semua.trim()) throw new Error('PDF ini tidak punya teks (kemungkinan hasil scan).');
      teksKe(semua, n + '.txt');
    }
    return;
  }
  if (j === 'word') {
    await muat('https://cdnjs.cloudflare.com/ajax/libs/mammoth/1.8.0/mammoth.browser.min.js');
    var data = {arrayBuffer: await f.arrayBuffer()};
    if (ke === 'TXT') return teksKe((await mammoth.extractRawText(data)).value, n + '.txt');
    var h = (await mammoth.convertToHtml(data)).value;
    return teksKe('<!DOCTYPE html><meta charset="utf-8">' + h, n + '.html', 'text/html');
  }
  if (j === 'tabel') {
    await muat('https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js');
    var wb = /\.csv$/i.test(f.name) ? XLSX.read(await f.text(), {type:'string', raw:true}) : XLSX.read(await f.arrayBuffer());
    if (ke === 'XLSX') return simpan(new Blob([XLSX.write(wb, {type:'array', bookType:'xlsx'})]), n + '.xlsx');
    if (ke === 'JSON') {
      var o = {};
      wb.SheetNames.forEach(function(s){ o[s] = XLSX.utils.sheet_to_json(wb.Sheets[s]); });
      return teksKe(JSON.stringify(o, null, 2), n + '.json', 'application/json');
    }
    return wb.SheetNames.forEach(function(s){
      var nama = n + (wb.SheetNames.length > 1 ? '-' + s : '') + '.' + ke.toLowerCase();
      if (ke === 'CSV') teksKe('\ufeff' + XLSX.utils.sheet_to_csv(wb.Sheets[s]), nama, 'text/csv');
      else teksKe(XLSX.utils.sheet_to_html(wb.Sheets[s]), nama, 'text/html');
    });
  }
  await muat(ZIPLIB);
  var z = await JSZip.loadAsync(f);
  var isiZip = Object.values(z.files).filter(function(x){ return !x.dir; });
  if (isiZip.length > 100) throw new Error('Maksimal 100 file per ZIP.');
  for (var k = 0; k < isiZip.length; k++) simpan(await isiZip[k].async('blob'), isiZip[k].name.split('/').pop());
}
ALAT.push({nama:'Konverter', ket:'Ubah gambar, PDF, Word, Excel, teks, dan ZIP.',
  terima:'.jpg,.jpeg,.jfif,.jfi,.png,.webp,.bmp,.gif,.avif,.heic,.heif,.pdf,.docx,.xlsx,.xls,.ods,.csv,.txt,.zip',
  opsi:'Konversi <b id="dari">file</b> ke<select id="ke"><option value="">pilih file dulu</option></select>',
  jalan:function(files){
    var ke = $('ke').value;
    if (!ke) throw new Error('Pilih file yang jenisnya sama.');
    return urut(files, function(f){ return ubah(f, ke); });
  }});

/* alat yang SUDAH dibuatkan halamannya di Blogger */
var SUDAH = ['konverter','kompres-gambar','ubah-format-gambar','gambar-ke-pdf','gabung-pdf','ambil-halaman-pdf','putar-pdf','hapus-halaman-pdf','nomor-halaman-pdf','pdf-ke-jpg'];
/* halaman yang alamatnya diberi angka oleh Blogger */
var KHUSUS = {'kompres-gambar':'/p/kompres-gambar_01034727956.html'};
function alamat(t){ if (KHUSUS[slug(t)]) return KHUSUS[slug(t)]; var s = slug(t); return SUDAH.indexOf(s) > -1 ? '/p/' + s + '.html' : '/#' + s; }
/* TAMPILAN: kotak upload, daftar file, hasil */
var pilihan = [], hasilFile = [];
var gaya = document.createElement('style');
gaya.textContent = '.dihalaman{display:block;box-shadow:0 8px 30px rgba(15,61,62,.12);text-align:center;border-radius:18px}'
 + 'dialog h2{margin:0 0 4px;font-size:28px}'
 + '.zona{display:block;border:2px dashed var(--hijau);border-radius:14px;background:var(--muda);padding:40px 16px;margin:16px 0;text-align:center;cursor:pointer}'
 + '.zona.aktif{border-color:var(--emas);background:#fdf6e8}.zona:focus-within{outline:3px solid var(--emas)}'
 + '.zona input{position:absolute;opacity:0;width:1px;height:1px}.zona b{display:inline-block;background:var(--hijau);color:#fff;border-radius:8px;padding:12px 26px}'
 + '.zona span{display:block;margin-top:8px;color:var(--redup)}'
 + '.baris{display:flex;align-items:center;gap:10px;border:1px solid var(--garis);border-radius:10px;padding:8px;margin:8px 0;text-align:left}'
 + '.baris img{width:46px;height:46px;object-fit:cover;border-radius:6px}.baris span{flex:1;min-width:0;word-break:break-all}'
 + '.baris button{border:1px solid var(--garis);background:#fff;border-radius:6px;padding:4px 10px;cursor:pointer}'
 + '#hasil a{display:block;background:var(--emas);color:var(--teks);font-weight:600;text-decoration:none;border-radius:8px;padding:12px;text-align:center}'
 + '.artikel{color:var(--redup);text-align:center}'
 + '.post-share-buttons,.sharing,.byline,.post-footer,.post-header,.blog-pager,.feed-links{display:none!important}';
document.head.appendChild(gaya);

var zona = document.createElement('label'), daftar = document.createElement('div');
zona.className = 'zona';
zona.innerHTML = '<b>Pilih file</b><span>atau seret file ke sini</span>';
$('file').parentNode.insertBefore(zona, $('file'));
zona.appendChild($('file'));
zona.parentNode.insertBefore(daftar, zona.nextSibling);

function ukuran(n){ return n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.ceil(n / 1024) + ' KB'; }
function tombol(teks, label, fn){
  var b = document.createElement('button');
  b.type = 'button'; b.textContent = teks; b.setAttribute('aria-label', label); b.onclick = fn;
  return b;
}
function gambarkan(){
  daftar.innerHTML = '';
  pilihan.forEach(function(f, i){
    var r = document.createElement('div'), t = document.createElement('span');
    r.className = 'baris';
    if (f.type.indexOf('image/') === 0) {
      var img = document.createElement('img');
      img.alt = ''; img.src = URL.createObjectURL(f);
      img.onload = function(){ URL.revokeObjectURL(img.src); };
      r.appendChild(img);
    }
    t.textContent = f.name + ' (' + ukuran(f.size) + ')';
    r.appendChild(t);
    if (i > 0) r.appendChild(tombol('\u2191', 'Naikkan urutan', function(){ pilihan.splice(i - 1, 0, pilihan.splice(i, 1)[0]); bersih(); gambarkan(); }));
    r.appendChild(tombol('Hapus', 'Hapus ' + f.name, function(){ pilihan.splice(i, 1); bersih(); gambarkan(); }));
    daftar.appendChild(r);
  });
}
function bersih(){ hasilFile = []; $('hasil').innerHTML = ''; $('status').textContent = ''; }
function tambah(list){
  if ($('jalan').disabled) return;
  var pdfSaja = $('file').accept === 'application/pdf';
  var cocok = Array.prototype.filter.call(list, function(f){
    return pdfSaja ? (f.type === 'application/pdf' || /\.pdf$/i.test(f.name)) : f.type.indexOf('image/') === 0;
  });
  if (!cocok.length) { $('status').textContent = 'Jenis file tidak cocok untuk alat ini.'; return; }
  pilihan = $('file').multiple ? pilihan.concat(cocok) : [cocok[0]];
  bersih(); gambarkan();
}
$('file').onchange = function(){ tambah(this.files); this.value = ''; };
zona.ondragover = function(e){ e.preventDefault(); zona.classList.add('aktif'); };
zona.ondragleave = function(){ zona.classList.remove('aktif'); };
zona.ondrop = function(e){ e.preventDefault(); zona.classList.remove('aktif'); tambah(e.dataTransfer.files); };

function unduhSemua(){
  if (hasilFile.length < 2) return;
  var sc = document.createElement('script');
  sc.src = 'https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js';
  var asal = hasilFile.slice();
  sc.onload = function(){
    var z = new JSZip();
    asal.forEach(function(h, i){ z.file((i + 1) + '-' + h.nama, h.blob); });
    z.generateAsync({type:'blob'}).then(function(b){ if (hasilFile.length && hasilFile[0] === asal[0]) simpan(b, 'semua-hasil.zip'); });
  };
  document.body.appendChild(sc);
}

var aktif = 0;
function slug(t){ return t.nama.toLowerCase().replace(/ /g, '-'); }
function buka(){
  var i = ALAT.findIndex(function(t){ return location.pathname === alamat(t) || '#' + slug(t) === location.hash; });
  if (i < 0) { if ($('panel').open) $('panel').close(); return; }
  aktif = i;
  var t = ALAT[i];
  $('judul').textContent = t.nama;
  $('ket').textContent = t.ket;
  $('file').value = '';
  $('file').accept = t.terima;
  $('file').multiple = /kompres|ubah|gambar-ke|gabung|konverter/.test(slug(t));
  $('opsi').innerHTML = t.opsi;
  $('status').textContent = '';
  $('hasil').innerHTML = '';
  pilihan = []; hasilFile = []; gambarkan();
  if (location.pathname === alamat(t)) { $('panel').classList.add('dihalaman'); if (!$('panel').open) $('panel').show(); }
  else if (!$('panel').open) $('panel').showModal();
}
ALAT.forEach(function(t){
  var g = /pdf/i.test(t.nama) ? 'pdf' : 'img';
  var m = document.createElement('a');
  m.href = alamat(t); m.textContent = t.nama;
  m.onclick = function(){ m.closest('details').open = false; };
  $('m-' + g).appendChild(m);
  var k = document.createElement('a');
  k.className = 'kartu'; k.href = alamat(t);
  k.innerHTML = '<h3></h3><p></p>';
  k.firstChild.textContent = t.nama; k.lastChild.textContent = t.ket;
  if ($('k-' + g)) $('k-' + g).appendChild(k);
});
$('tutup').onclick = function(){ $('panel').close(); };
$('panel').onclose = function(){ history.replaceState(null, '', location.pathname + location.search); };
window.addEventListener('hashchange', buka);
$('jalan').onclick = function(){
  var files = pilihan.slice();
  if (!files.length) { $('status').textContent = 'Pilih file dulu.'; return; }
  bersih();
  $('status').textContent = 'Lagi diproses...';
  $('jalan').disabled = true;
  Promise.resolve().then(function(){ return ALAT[aktif].jalan(files); })
    .then(function(){
      var jumlah = function(n, x){ return n + (x.size || x.blob.size); };
      $('status').textContent = ALAT[aktif].nama === 'Kompres gambar' ? 'Selesai. Total ' + ukuran(files.reduce(jumlah, 0)) + ' jadi ' + ukuran(hasilFile.reduce(jumlah, 0)) + '.' : 'Selesai. Klik tombol untuk mengunduh.';
      unduhSemua();
    })
    .catch(function(e){ $('status').textContent = 'Gagal: ' + e.message; })
    .then(function(){ $('jalan').disabled = false; });
};
/* FITUR DETAIL: Kompres gambar dan PDF ke JPG */
var KOMPRES = ALAT[0], JPG = ALAT.filter(function(t){ return t.nama === 'PDF ke JPG'; })[0];
var jeda, giliran = 0;
function jadwal(){
  clearTimeout(jeda);
  jeda = setTimeout(function(){
    if (ALAT[aktif] !== KOMPRES || !pilihan.length) return;
    if ($('jalan').disabled) return jadwal();
    $('jalan').click();
  }, 500);
}

KOMPRES.opsi = 'Tingkat kompresi: <b id="persen">60%</b><input id="q" type="range" min="5" max="95" step="5" value="60"/>'
  + 'Target ukuran per foto dalam KB (opsional)<input id="kb" type="number" min="10" placeholder="contoh: 100"/>'
  + 'Lebar maksimal dalam piksel (opsional)<input id="w" type="number" min="50" placeholder="ukuran asli"/>';

async function kecilkan(f){
  var lebar = +$('w').value || 0, target = (+$('kb').value || 0) * 1024;
  var c = await kanvas(f, lebar);
  if (!target) return keBlob(c, 'image/jpeg', 1 - $('q').value / 100);
  for (var n = 0; n < 12; n++) {
    var bawah = 0.1, atas = 0.95, hasil = null;
    for (var i = 0; i < 6; i++) {
      var q = (bawah + atas) / 2, b = await keBlob(c, 'image/jpeg', q);
      if (b.size <= target) { hasil = b; bawah = q; } else atas = q;
    }
    if (hasil) return hasil;
    c = await kanvas(f, Math.max(1, Math.round(c.width * 0.8)));
  }
  throw new Error('Target ukuran terlalu kecil untuk ' + f.name);
}
KOMPRES.jalan = function(files){
  return urut(files, async function(f){
    var b = await kecilkan(f), nama = dasar(f) + '-kecil.jpg';
    if (f.type === 'image/jpeg' && !+$('w').value && b.size >= f.size) { b = f; nama = f.name; }
    simpan(b, nama);
    $('hasil').lastChild.textContent += ', asli ' + ukuran(f.size);
  });
};

JPG.opsi = '<div id="atur" hidden>Resolusi<select id="dpi"><option value="96">Kecil (96 DPI)</option><option value="150" selected>Sedang (150 DPI)</option><option value="200">Tajam (200 DPI)</option></select>'
  + 'Kualitas JPG<select id="mutu"><option value="0.7">Hemat</option><option value="0.9" selected>Bagus</option><option value="1">Maksimal</option></select></div>'
  + '<div id="hlm" class="hlm"></div>';

function bukaPdf(f){
  pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
  return f.arrayBuffer().then(function(b){ return pdfjsLib.getDocument({data:b}).promise; });
}
async function gambarHalaman(d, n, skala){
  var p = await d.getPage(n), v = p.getViewport({scale:skala}), c = document.createElement('canvas');
  c.width = v.width; c.height = v.height;
  await p.render({canvasContext:c.getContext('2d'), viewport:v}).promise;
  return c;
}
async function pratinjau(){
  var ini = ++giliran, kotak = $('hlm');
  if (!kotak) return;
  kotak.innerHTML = ''; $('atur').hidden = !pilihan.length;
  if (!pilihan.length) return;
  try {
    var d = await bukaPdf(pilihan[0]);
    if (ini !== giliran) return;
    var semua = tombol('Pilih / kosongkan semua', 'Pilih atau kosongkan semua halaman', function(){
      var cek = Array.from(kotak.querySelectorAll('input')), isi = cek.some(function(x){ return !x.checked; });
      cek.forEach(function(x){ x.checked = isi; });
    });
    semua.className = 'semua';
    kotak.appendChild(semua);
    var label = [];
    for (var n = 1; n <= d.numPages; n++) {
      var l = document.createElement('label');
      l.innerHTML = '<input type="checkbox" checked value="' + n + '"/> ' + n;
      kotak.appendChild(l); label.push(l);
    }
    for (var i = 0; i < label.length; i++) {
      var c = await gambarHalaman(d, i + 1, 0.25);
      if (ini !== giliran) return;
      label[i].insertBefore(c, label[i].firstChild);
    }
  } catch (e) { if (ini === giliran) $('status').textContent = 'PDF tidak bisa dibuka: ' + e.message; }
}
JPG.jalan = async function(files){
  var no = Array.from($('hlm').querySelectorAll('input:checked')).map(function(x){ return +x.value; });
  if (!no.length) throw new Error('Pilih minimal satu halaman.');
  var skala = $('dpi').value / 72, mutu = +$('mutu').value, d = await bukaPdf(files[0]);
  return urut(no, async function(n){
    var j = await keBlob(await gambarHalaman(d, n, skala), 'image/jpeg', mutu);
    simpan(j, dasar(files[0]) + '-' + n + '.jpg');
  });
};

var gambarLama = gambarkan;
gambarkan = function(){
  gambarLama();
  if (ALAT[aktif] === JPG) pratinjau();
  if (ALAT[aktif] === KOMPRES && pilihan.length) {
    daftar.appendChild(tombol('Hapus semua', 'Hapus semua file', function(){ pilihan = []; bersih(); gambarLama(); }));
    jadwal();
  }
};
$('opsi').addEventListener('change', function(){
  if (ALAT[aktif] !== KOMPRES) return;
  jadwal();
});
$('opsi').addEventListener('input', function(e){ if (e.target.id === 'q' && $('persen')) $('persen').textContent = e.target.value + '%'; });
gaya.textContent += '.hlm{display:flex;flex-wrap:wrap;gap:10px;justify-content:center;max-height:340px;overflow:auto;margin-bottom:14px}'
  + '.hlm label{border:1px solid var(--garis);border-radius:8px;padding:6px;cursor:pointer}.hlm canvas{display:block;max-width:110px;height:auto;margin-bottom:4px}'
  + '.hlm input{width:auto;margin:0}.hlm .semua{width:100%;background:var(--muda);border:0;padding:8px;cursor:pointer}';

/* terima JFIF/JFI dan atur pilihan format konverter */
ALAT.forEach(function(t){ if (t.terima === 'image/*') t.terima = 'image/*,.jfif,.jfi'; });
tambah = function(list){
  if ($('jalan').disabled) return;
  var t = ALAT[aktif], cocok = Array.prototype.filter.call(list, function(f){
    if (t.nama === 'Konverter') return !!jenis(f);
    if (t.terima === 'application/pdf') return /\.pdf$/i.test(f.name) || f.type === 'application/pdf';
    return f.type.indexOf('image/') === 0 || /\.(jfif|jfi)$/i.test(f.name);
  });
  if (!cocok.length) { $('status').textContent = 'Jenis file tidak cocok untuk alat ini.'; return; }
  pilihan = $('file').multiple ? pilihan.concat(cocok) : [cocok[0]];
  bersih(); gambarkan();
};
var gambarSebelum = gambarkan;
gambarkan = function(){
  gambarSebelum();
  if (ALAT[aktif].nama !== 'Konverter' || !$('ke')) return;
  var j = pilihan.map(jenis), satu = j.length && j.every(function(x){ return x === j[0]; });
  $('dari').textContent = satu ? j[0] : 'file';
  $('ke').innerHTML = '';
  (satu ? JENIS[j[0]].ke : []).forEach(function(k){ $('ke').add(new Option(k, k)); });
  if (!satu) $('ke').add(new Option(j.length ? 'jenis file harus sama' : 'pilih file dulu', ''));
};

buka();
