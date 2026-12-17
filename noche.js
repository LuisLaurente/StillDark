(() => {
  const sheet = new CSSStyleSheet();
  const mark = "data-noche-adaptativa";
  const white = [255,255,255];
  const ctx = document.createElement("canvas").getContext("2d", {willReadFrequently:true});
  const cache = new Map();
  let previous = new Set(), timer, active;

  // Chrome también puede devolver oklch(), color(display-p3 ...) y otras sintaxis.
  function read(value) {
    if (cache.has(value)) return cache.get(value);
    let color;
    if (value.startsWith("rgb")) {
      color = value.match(/[\d.]+/g).map(Number);
      color[3] ??= 1;
    } else {
      ctx.clearRect(0,0,1,1);
      ctx.fillStyle = value;
      ctx.fillRect(0,0,1,1);
      color = [...ctx.getImageData(0,0,1,1).data];
      color[3] /= 255;
    }
    cache.set(value,color);
    return color;
  }

  function lum(c) {
    return [0.2126,0.7152,0.0722].reduce((sum,w,i) => {
      const x = c[i]/255;
      return sum + w*(x<=0.04045 ? x/12.92 : ((x+0.055)/1.055)**2.4);
    },0);
  }

  const mix = (a,b,t) => [0,1,2].map(i => Math.round(a[i]*(1-t)+b[i]*t));
  const css = (c,a=1) => "rgba("+c.slice(0,3).join(",")+","+a+")";
  function dark(c) {
    const l = lum(c);
    return l<=0.14 ? c : mix(c,[14,16,21],1-0.18/Math.sqrt(l)+0.14*l);
  }

  function ink(c,b) {
    if (!c[3]) return;
    const base = lum(b)+0.05;
    for (let i=0;i<=20;i++) {
      const x = mix(c,white,i/20);
      const ratio = (lum(mix(b,x,c[3]))+0.05)/base;
      if (!i && Math.max(ratio,1/ratio)>=4.5) return;
      if (ratio>=7 || (i===20 && ratio>=4.5)) return css(x,c[3]);
    }
    return css(white);
  }

  function scan() {
    // Leer el diseño original antes de aplicar las nuevas reglas en bloque.
    sheet.disabled = true;
    try {
      cache.clear();
      const backgrounds = new WeakMap(), rules = new Map(), next = new Map();
      const root = document.documentElement;
      const body = document.body;
      const transparentRoot = !read(getComputedStyle(root).backgroundColor)[3];
      const canvas = transparentRoot && body
        ? read(getComputedStyle(body).backgroundColor) : [0,0,0,0];
      const base = mix(white,canvas,canvas[3]);
      for (const el of document.querySelectorAll("*")) {
        if (!(el instanceof HTMLElement) || el.matches("script,style,link,meta,head,title,source")) continue;
        const s = getComputedStyle(el);
        const parent = backgrounds.has(el.parentElement) ? backgrounds.get(el.parentElement) : dark(base);
        const bg = read(s.backgroundColor);
        let rule = "", effective = parent;
        if (bg[3]) {
          const target = dark(bg);
          effective = mix(parent ?? dark(white),target,bg[3]);
          if (target !== bg) rule += "background-color:"+css(target,bg[3])+"!important;";
        } else if (el===root && !canvas[3]) {
          rule += "background-color:"+css(dark(white))+"!important;";
        }
        // Evitar deducir el contraste a partir de un fondo fotográfico.
        if (s.backgroundImage!=="none" || (parent===null && bg[3]<1)) effective=null;
        backgrounds.set(el,effective);
        if (effective && !el.matches("img,video,canvas,iframe,picture")) {
          const color = ink(read(s.color),effective);
          if (color) rule += "color:"+color+"!important;";
        }
        if (rule) {
          if (!rules.has(rule)) rules.set(rule,rules.size);
          next.set(el,String(rules.get(rule)));
        }
      }
      for (const el of previous) if (!next.has(el)) el.removeAttribute(mark);
      for (const [el,id] of next) if (el.getAttribute(mark)!==id) el.setAttribute(mark,id);
      previous = new Set(next.keys());
      sheet.replaceSync([...rules].map(([rule,id]) =>
        '['+mark+'="'+id+'"]{'+rule+'}').join("\n"));
    } finally {
      sheet.disabled = false;
    }
  }

  function schedule() {
    if (!active || timer) return;
    timer = setTimeout(() => { timer=null; scan(); },200);
  }
  const observer = new MutationObserver(schedule);
  function toggle(on) {
    if (active===on) return;
    active=on;
    if (on) {
      document.adoptedStyleSheets.push(sheet);
      scan();
      observer.observe(document.documentElement,{
        subtree:true, childList:true, attributes:true,
        attributeFilter:["class","style","data-theme","data-mode","hidden","open"]
      });
    } else {
      observer.disconnect();
      clearTimeout(timer);
      timer=null;
      document.adoptedStyleSheets = document.adoptedStyleSheets.filter(s=>s!==sheet);
      for (const el of previous) el.removeAttribute(mark);
      previous.clear();
    }
  }
  window.addEventListener("resize",schedule);
  document.addEventListener("load",e=>{ if(e.target instanceof HTMLLinkElement) schedule(); },true);
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change",schedule);
  chrome.storage.onChanged.addListener((changes,area)=>{
    if (area==="local" && changes.activo) toggle(changes.activo.newValue);
  });
  chrome.storage.local.get({activo:true}).then(({activo})=>toggle(activo));
})();
