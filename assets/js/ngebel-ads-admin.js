/* Satu jalur persetujuan iklan untuk master-admin.html dan admin-iklan.html */
(function(){
  /* Kontrak RPC live 22-12-2026: satu parameter untuk ACC, dua untuk penolakan. */
  function call(sb,name,args){ return sb.rpc(name,args).then(function(r){
    if(r.error) throw r.error;
    if(r.data===false) throw new Error(name+' mengembalikan false: kampanye tidak diubah.');
    return r.data; }); }
  window.NgebelAdsAdmin={
    /* '' = boleh disetujui */
    blockReason:function(p){
      if(!p) return 'Tagihan belum ada';
      var m=p.payment_method||p.method;
      if(m==='gateway') return p.status==='paid'?'':'Menunggu callback Duitku (belum lunas)';
      if(m!=='manual'&&m!=='transfer_manual') return 'Metode pembayaran tidak dikenal';
      return ['pending','awaiting_payment','paid'].indexOf(p.status)>=0?'':'Status pembayaran '+p.status;
    },
    latest:function(list,campaignId){ return list.filter(function(p){return p.campaign_id===campaignId;})
      .sort(function(x,y){return String(y.created_at).localeCompare(String(x.created_at));})[0]||null; },
    canDecide:function(status){ return ['pending_review','approved','awaiting_payment'].indexOf(status)>=0; },
    approve:function(sb,id){ return call(sb,'admin_approve_ad_campaign',{p_campaign_id:id}); },
    reject:function(sb,id){ return call(sb,'admin_review_campaign',{p_campaign:id,p_approve:false}); }
  };
})();
