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

/* alat yang SUDAH dibuatkan halamannya di Blogger */
var SUDAH = ['pdf-ke-jpg', 'gabung-pdf'];
function alamat(t){ var s = slug(t); return SUDAH.indexOf(s) > -1 ? '/p/' + s + '.html' : '/#' + s; }
var aktif = 0;
function slug(t){ return t.nama.toLowerCase().replace(/ /g, '-'); }
function buka(){
  var i = ALAT.findIndex(function(t){ return location.pathname === '/p/' + slug(t) + '.html' || '#' + slug(t) === location.hash; });
  if (i < 0) { if ($('panel').open) $('panel').close(); return; }
  aktif = i;
  var t = ALAT[i];
  $('judul').textContent = t.nama;
  $('ket').textContent = t.ket;
  $('file').value = '';
  $('file').accept = t.terima;
  $('file').multiple = /kompres|ubah|gambar-ke|gabung/.test(slug(t));
  $('opsi').innerHTML = t.opsi;
  $('status').textContent = '';
  $('hasil').innerHTML = '';
  if (location.pathname.indexOf('/p/' + slug(t) + '.html') === 0) { $('panel').classList.add('dihalaman'); if (!$('panel').open) $('panel').show(); }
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
  var files = Array.prototype.slice.call($('file').files);
  if (!files.length) { $('status').textContent = 'Pilih file dulu.'; return; }
  $('hasil').innerHTML = '';
  $('status').textContent = 'Lagi diproses...';
  $('jalan').disabled = true;
  Promise.resolve().then(function(){ return ALAT[aktif].jalan(files); })
    .then(function(){ $('status').textContent = 'Selesai.'; })
    .catch(function(e){ $('status').textContent = 'Gagal: ' + e.message; })
    .then(function(){ $('jalan').disabled = false; });
};
buka();
