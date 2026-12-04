/*
 * 마지막 입력 방식(마우스·터치 / 키보드)을 <html data-input>에 남긴다.
 * 시트·모달이 닫히며 프로그램으로 포커스를 돌려줄 때처럼 브라우저가 클릭·터치 뒤에도 포커스 링을 그리는 경우를 막고,
 * 키보드 탐색을 시작하면 링이 다시 보인다(globals.css).
 */
const NAVIGATION_KEYS = new Set(["Tab", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Home", "End"]);

export function isKeyboardNavigation(key: string, typing: boolean): boolean {
  return NAVIGATION_KEYS.has(key) ? key === "Tab" || !typing : !typing && (key === "Enter" || key === " ");
}

export function watchInputModality(): () => void {
  const root = document.documentElement;
  const onPointer = () => (root.dataset.input = "pointer");
  const onKey = (e: KeyboardEvent) => {
    const typing = e.target instanceof HTMLElement && e.target.matches("input,textarea,select,[contenteditable]");
    if (isKeyboardNavigation(e.key, typing)) root.dataset.input = "keyboard";
  };
  window.addEventListener("pointerdown", onPointer, true);
  window.addEventListener("keydown", onKey, true);
  return () => {
    window.removeEventListener("pointerdown", onPointer, true);
    window.removeEventListener("keydown", onKey, true);
  };
}
