// Click a paper: it flips over, then a title page and its summary grow out of it. Closing the summary turns the paper back.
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
  sheet.setAttribute("aria-label", text.querySelector("h2").textContent);
  sheet.showModal();
  flipping = false;
  sheet.scrollTop = 0;
  if (still.matches) return;
  // Grow the first page out of the card. The scaling is around the middle of the sheet, hence the offsets.
  const from = card.getBoundingClientRect(), page = text.querySelector(".page").getBoundingClientRect(), all = sheet.getBoundingClientRect();
  const middle = (box) => [box.x + box.width / 2, box.y + box.height / 2];
  const scale = [from.width / page.width, from.height / page.height];
  const move = [0, 1].map((i) => middle(from)[i] - middle(all)[i] - scale[i] * (middle(page)[i] - middle(all)[i]));
  sheet.animate([
    { transform: `translate(${move[0]}px, ${move[1]}px) scale(${scale[0]}, ${scale[1]})` },
    { transform: "none" },
  ], { duration: 350, easing: "ease-out" });
}

for (const paper of document.querySelectorAll(".paper")) paper.addEventListener("click", () => show(paper));
document.getElementById("close").addEventListener("click", () => sheet.close());
sheet.addEventListener("click", (event) => { if (event.target === sheet) sheet.close(); }); // outside the pages
