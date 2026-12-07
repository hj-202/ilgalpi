/*
 * 배경(딤) 눌러 닫기 판정. 브라우저는 누른 곳과 놓은 곳이 다르면 두 곳의 공통 부모에 click을 보내므로,
 * click만 보면 시트 안 입력창에서 드래그해 바깥에서 놓은 것도 배경 클릭이 된다. 누름·놓음·click이 모두 배경일 때만 닫는다.
 */
type Press = { target: unknown; currentTarget: unknown };

const onSelf = (e: Press) => e.target === e.currentTarget;

export function createBackdropPress() {
  let down = false;
  let up = false;
  return {
    down(e: Press) {
      down = onSelf(e);
      up = false;
    },
    up(e: Press) {
      up = onSelf(e);
    },
    /** 이번 click이 배경을 누른 것인지 */
    click(e: Press): boolean {
      const pressed = down && up && onSelf(e);
      down = up = false;
      return pressed;
    },
  };
}
