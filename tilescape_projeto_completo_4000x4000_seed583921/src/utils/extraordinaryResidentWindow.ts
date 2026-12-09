import type { ExtraordinaryResidentProfile } from '../types/resident-qualification';

const number = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 });
const educationNames = [
  'Sem escolaridade',
  'Escolaridade nível 1',
  'Escolaridade nível 2',
  'Escolaridade nível 3',
  'Escolaridade nível 4',
];

export function openExtraordinaryResidentWindow(
  person: ExtraordinaryResidentProfile,
  cityName: string,
): boolean {
  const popup = window.open(
    '',
    `resident-${person.id}`,
    'popup,width=560,height=680,resizable=yes,scrollbars=yes',
  );
  if (!popup) return false;

  popup.opener = null;
  const popupDocument = popup.document;
  popupDocument.title = `${person.name} — morador extraordinário`;
  popupDocument.documentElement.lang = 'pt-BR';
  const style = popupDocument.createElement('style');
  style.textContent = `
    * { box-sizing: border-box; }
    body { margin: 0; min-height: 100vh; padding: 32px 20px; color: #eee8d8; background: #101914; font: 14px system-ui, sans-serif; }
    main { width: min(100%, 520px); margin: 0 auto; padding: 26px; border: 1px solid rgba(219,201,158,.22); border-radius: 14px; background: #18231c; }
    h1 { margin: 0; font-size: 21px; }
    p { margin: 8px 0 22px; color: #a6a897; }
    dl { display: grid; gap: 0; margin: 0; }
    dl div { display: grid; grid-template-columns: minmax(120px, 1fr) 1.2fr; gap: 12px; padding: 12px 0; border-top: 1px solid rgba(219,201,158,.12); }
    dt { color: #bca976; } dd { margin: 0; overflow-wrap: anywhere; }
  `;
  const main = popupDocument.createElement('main');
  const title = popupDocument.createElement('h1');
  title.textContent = person.name;
  const subtitle = popupDocument.createElement('p');
  subtitle.textContent = `Morador extraordinário de ${cityName}`;
  const details = popupDocument.createElement('dl');
  const rows = [
    ['Identificação', person.id],
    ['Idade', `${number.format(person.age)} anos`],
    ['Status', person.status === 'active' ? 'Ativo' : 'Dependente'],
    ['Escolaridade', educationNames[person.educationLevel]],
    ['Qualificação', number.format(person.qualification)],
    ['Residência', person.residence],
    ['Local de trabalho', person.workplace ?? 'Sem emprego'],
  ];
  for (const [label, value] of rows) {
    const row = popupDocument.createElement('div');
    const term = popupDocument.createElement('dt');
    term.textContent = label;
    const description = popupDocument.createElement('dd');
    description.textContent = value;
    row.append(term, description);
    details.append(row);
  }
  main.append(title, subtitle, details);
  popupDocument.head.replaceChildren(style);
  popupDocument.body.replaceChildren(main);
  popup.focus();
  return true;
}
