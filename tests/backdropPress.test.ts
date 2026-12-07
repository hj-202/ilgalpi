import { describe, expect, it } from "vitest";
import { createBackdropPress } from "../lib/backdropPress";

const dim = {};
const input = {};
/** target에서 일어나 배경 핸들러까지 올라온 이벤트 */
const at = (target: object) => ({ target, currentTarget: dim });

function gesture(downOn: object, upOn: object) {
  const press = createBackdropPress();
  press.down(at(downOn));
  press.up(at(upOn));
  // 누른 곳과 놓은 곳이 다르면 click은 공통 부모(배경)에서 일어난다
  return press.click(at(downOn === upOn ? downOn : dim));
}

describe("배경 눌러 닫기", () => {
  it("배경을 눌렀다 배경에서 놓으면 닫는다", () => {
    expect(gesture(dim, dim)).toBe(true);
  });

  it("입력창에서 드래그해 배경에서 놓으면 닫지 않는다", () => {
    expect(gesture(input, dim)).toBe(false);
  });

  it("배경에서 눌러 시트 안에서 놓거나 시트 안을 누르면 닫지 않는다", () => {
    expect(gesture(dim, input)).toBe(false);
    expect(gesture(input, input)).toBe(false);
  });

  it("이전 누름이 다음 click에 남지 않는다", () => {
    const press = createBackdropPress();
    press.down(at(dim));
    press.up(at(dim));
    expect(press.click(at(dim))).toBe(true);
    expect(press.click(at(dim))).toBe(false);
  });
});
