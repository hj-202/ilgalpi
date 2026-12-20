// public/icons/clover/clover_0~4.svg(Figma 원본 export) → components/cloverAssets.ts
// 경로·컬러는 건드리지 않고 id 속성만 제거한다. 4단계(100%)의 최상위 Vector 3개는 개별 파티클로 분리해 순차 등장 모션에 쓴다.
import { readFileSync, writeFileSync } from "node:fs";

const stages = [];
for (let n = 0; n <= 4; n++) {
  const lines = readFileSync(new URL(`../public/icons/clover/clover_${n}.svg`, import.meta.url), "utf8").split("\n").map((l) => l.trim()).filter(Boolean);
  const viewBox = lines[0].match(/viewBox="([^"]+)"/)[1];
  const inner = lines.slice(2, -2).map((l) => l.replace(/ id="[^"]*"/g, ""));
  const body = [];
  const particles = [];
  let depth = 0;
  for (const l of inner) {
    const isTopPath = depth === 0 && l.startsWith("<path");
    if (n === 4 && isTopPath) particles.push(l);
    else body.push(l);
    if (l.startsWith("<g")) depth++;
    if (l.startsWith("</g")) depth--;
  }
  stages.push({ viewBox, body: body.join(""), particles });
}
const out = `// 자동 생성: node scripts/build-clover-assets.mjs (원본: public/icons/clover/*.svg). 직접 수정하지 않는다.
export const CLOVER_STAGES: ReadonlyArray<{ viewBox: string; body: string; particles: readonly string[] }> = ${JSON.stringify(stages, null, 2)};
`;
writeFileSync(new URL("../components/cloverAssets.ts", import.meta.url), out);
console.log(stages.map((s, i) => `${i}: body ${s.body.length}B, particles ${s.particles.length}`).join("\n"));
