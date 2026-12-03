// נטען רק אצל בעל האתר (עוגייה חתומה מהשרת): מוסיף את "ניהול" לתפריט ולהגדרות. לגולשים אחרים הקובץ הזה בכלל לא מוגש.
(function () {
  function menu() {
    var m = document.getElementById("menu");
    if (!m || document.getElementById("own-menu")) return;
    var a = document.createElement("a");
    a.id = "own-menu"; a.href = "/admin"; a.setAttribute("role", "menuitem"); a.textContent = "ניהול";
    m.insertBefore(a, m.firstChild);
  }
  function settings() {
    var rows = document.getElementById("rows");
    if (!rows || document.getElementById("own-set")) return;
    var d = document.createElement("div");
    d.id = "own-set";
    d.innerHTML = '<div class="set-sec">ניהול</div><a class="set-row" href="/admin">' + (window.icon ? icon("gear", 24, 1.7) : "") +
      '<span class="txt"><b>לוח הבקרה</b><small>מבזקים, פרסומות ופניות</small></span></a>';
    rows.insertBefore(d, rows.children[2] || null);
  }
  function init() {
    menu(); settings();
    var rows = document.getElementById("rows");
    if (rows) new MutationObserver(function () { settings(); }).observe(rows, { childList: true });
  }
  if (document.readyState === "complete") init(); else window.addEventListener("load", init);
})();
