// Click a paper: it flips over, then its summary grows out of it. Closing the summary turns the paper back.
const sheet = document.getElementById("sheet");
const text = document.getElementById("text");
const still = matchMedia("(prefers-reduced-motion: reduce)");
let flipping = false;

async function show(paper) {
  if (flipping || sheet.open) return;
  flipping = true;
  paper.classList.add("flipped");
  const card = paper.querySelector(".card");
  const flip = parseFloat(getComputedStyle(card).transitionDuration) * 1000;
  await new Promise((done) => setTimeout(done, flip));
  text.replaceChildren(document.getElementById(`summary-${paper.dataset.id}`).content.cloneNode(true));
  sheet.addEventListener("close", () => paper.classList.remove("flipped"), { once: true });
  sheet.showModal();
  flipping = false;
  sheet.scrollTop = 0;
  if (still.matches) return;
  const from = card.getBoundingClientRect(), to = sheet.getBoundingClientRect();
  const x = from.x + from.width / 2 - to.x - to.width / 2, y = from.y + from.height / 2 - to.y - to.height / 2;
  sheet.animate([
    { transform: `translate(${x}px, ${y}px) scale(${from.width / to.width}, ${from.height / to.height})` },
    { transform: "none" },
  ], { duration: 350, easing: "ease-out" });
}

for (const paper of document.querySelectorAll(".paper")) paper.addEventListener("click", () => show(paper));
document.getElementById("close").addEventListener("click", () => sheet.close());
sheet.addEventListener("click", (event) => { if (event.target === sheet) sheet.close(); }); // outside the sheet
