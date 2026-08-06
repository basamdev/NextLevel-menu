/** Single click vs double click navigation for brand logos */
export function bindLogoNav(el, singleHref, doubleHref, delayMs) {
  if (!el) return;
  const delay = delayMs || 280;
  let timer = null;

  el.style.cursor = "pointer";
  if (el.tagName === "A") el.setAttribute("href", "#");

  el.addEventListener("click", function (e) {
    e.preventDefault();
    e.stopPropagation();
    if (timer) {
      clearTimeout(timer);
      timer = null;
      window.location.href = doubleHref;
      return;
    }
    timer = setTimeout(function () {
      timer = null;
      window.location.href = singleHref;
    }, delay);
  });

  el.addEventListener("dblclick", function (e) {
    e.preventDefault();
    e.stopPropagation();
  });
}
