export const TABS = {
  justify: 'justify',
  move: 'move',
  defer: 'defer',
  mustfix: 'mustfix',
};

/** Process strip = tablist. Counts come from live queue data. */
export const PROCESS_STEPS = [
  {
    id: TABS.justify,
    step: 1,
    role: 'Dev',
    title: 'Justification',
    hint: 'Why deferred',
  },
  {
    id: TABS.move,
    step: 2,
    role: 'Dev DRI',
    title: 'Move (fixVersion)',
    hint: 'Rulebook target',
  },
  {
    id: TABS.defer,
    step: 3,
    role: 'QA DRI',
    title: 'Deferral Label',
    hint: '{release}-deferred',
  },
  {
    id: TABS.mustfix,
    step: 4,
    role: 'Dev DRI \u00B7 QA DRI \u00B7 QA',
    title: 'Must-fix',
    hint: 'when mustfix added',
    branch: true,
  },
];
