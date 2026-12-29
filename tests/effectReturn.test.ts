import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// effect가 식의 값을 돌려주면 React가 정리 함수로 호출해 화면 전환 때 죽는다(scrollIntoView의 Promise로 실제 발생)
describe("useEffect 본문", () => {
  it("중괄호 없는 화살표 본문을 쓰지 않는다", () => {
    const bad = ["components", "hooks"].flatMap((dir) =>
      (readdirSync(dir, { recursive: true }) as string[])
        .filter((f) => /\.tsx?$/.test(f))
        .filter((f) => /use(Layout)?Effect\(\s*\(\)\s*=>\s*(?![\s{])/.test(
          // watchInputModality는 정리 함수를 돌려주는 정상 사용
          readFileSync(`${dir}/${f}`, "utf8").replace("useEffect(() => watchInputModality(), [])", ""),
        ))
        .map((f) => `${dir}/${f}`),
    );
    expect(bad).toEqual([]);
  });
});
