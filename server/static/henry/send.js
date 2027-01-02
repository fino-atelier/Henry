// 수동 발송에서 템플릿을 고르면 종류, 제목, 내용을 채운다.
document.addEventListener("DOMContentLoaded", () => {
  const data = document.getElementById("template-texts");
  if (!data) return;
  const texts = JSON.parse(data.textContent);
  const field = (name) => document.querySelector(`#content-main [name="${name}"]`);
  const [template, source, title, body] = ["template", "source", "title", "body"].map(field);
  const action = field("action");
  const alarm = field("alarm");
  let chosen = template.value;
  let written = action.value;

  template.addEventListener("change", () => {
    const next = texts[template.value];
    const before = texts[chosen] ?? { title: "", body: "" };
    const edited = title.value !== before.title || body.value !== before.body;
    const typed = title.value || body.value;
    if (next && edited && typed && !confirm("쓰던 제목과 내용을 템플릿으로 바꿀까요?")) {
      template.value = chosen;
      return;
    }
    chosen = template.value;
    if (!next) return;
    if (next.source) source.value = next.source;
    title.value = next.title;
    body.value = next.body;
    alarm.checked = next.alarm;
    action.value = written = "";
  });

  // 처음에는 빈칸에 넣고, 다시 고르면 앞에 넣은 문구를 바꾼다.
  action.addEventListener("change", () => {
    const place = written && body.value.includes(written) ? written : "[행동요령]";
    body.value = body.value.replace(place, () => action.value || "[행동요령]");
    written = action.value;
  });
});
