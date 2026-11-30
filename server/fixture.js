import { labels, questions, starterReplies } from '../public/session.js';
import { requiresFreeSteps } from './workflows.js';

const creative = [
  {
    title: 'Creative technology',
    overview: 'Build interactive experiences that bring art and software together.',
    qualifications: ['A computing or creative technology degree can help. A small portfolio can demonstrate your practice.'],
    roles: ['Creative technologist', 'Interactive developer'],
    progression: ['Start with small prototypes, then explore collaborative installations and client work.'],
  },
  {
    title: 'Human–computer interaction research',
    overview: 'Investigate how people use interactive tools and what can make them more usable.',
    qualifications: ['Computing and research methods are useful. Some research posts ask for postgraduate study.'],
    roles: ['User researcher', 'HCI research assistant'],
    progression: ['Try a small usability study, then explore research projects and specialist roles.'],
  },
  {
    title: 'Accessible game development',
    overview: 'Design playful software that more people can use and enjoy.',
    qualifications: ['Programming and accessible interaction design are useful. A playable project can help show your approach.'],
    roles: ['Gameplay programmer', 'Game accessibility specialist'],
    progression: ['Build an accessible prototype, then explore studio or independent production work.'],
  },
];
const general = [
  {
    title: 'Software development',
    overview: 'Explore how to design, build and maintain useful software.',
    qualifications: ['A computing degree or equivalent practical experience can help.'],
    roles: ['Junior software developer', 'Software engineer'],
    progression: ['Build a small project, then try collaborative delivery and deeper specialisation.'],
  },
  {
    title: 'Computing education',
    overview: 'Explore how people learn programming and how tools can support them.',
    qualifications: ['Computing experience helps. Formal teaching roles can have additional qualifications.'],
    roles: ['Computing outreach assistant', 'Learning technology developer'],
    progression: ['Try an explanation or workshop, then explore teaching tools or education research.'],
  },
  {
    title: 'Data visualisation',
    overview: 'Make data easier to explore and explain through clear visual interfaces.',
    qualifications: ['Programming, basic statistics and visual communication are useful.'],
    roles: ['Data visualisation developer', 'Data journalist'],
    progression: ['Try a visual story using a small dataset, then explore collaborative data projects.'],
  },
];

const step = (text, phase, cost = 'free') => ({ text, phase, cost, existingId: '' });
const experiments = {
  'Creative technology': 'Choose one interaction from your art project and make a small prototype with tools you already have.',
  'Human–computer interaction research': 'Write one question about how someone uses an interactive tool and draft a short usability task.',
  'Accessible game development': 'Sketch a simple playable interaction and try making it usable with keyboard controls.',
  'Software development': 'Pick a small problem and sketch an application that could help someone solve it.',
  'Computing education': 'Write a short explanation of a concept you know and try it with a peer.',
  'Data visualisation': 'Use a small dataset you already have to sketch a visual explanation of one pattern.',
};

function optionFixtures(profile) {
  const careerEvidence = profile.filter(item => item.category !== 'constraints');
  const evidence = careerEvidence.length ? careerEvidence : profile;
  const paths = evidence.some(item => /creativ|\bart\b|interactive|design/i.test(item.text)) ? creative : general;
  return {
    options: paths.map((option, index) => {
      const detail = evidence[index % evidence.length];
      return {
        ...option, evidenceIds: [detail.id],
        why: 'Try comparing this direction with what you shared under ' + labels[detail.category].toLowerCase() + '.',
      };
    }),
  };
}

export const fixtureModel = {
  async generate(name, _workflow, input) {
    if (name === 'interview') {
      const quote = /[\p{L}\p{N}]/u.test(input.answer) && !/^(idk|i (?:do not|don’t|don't) know|not sure|no idea)[.!]?$/i.test(input.answer.trim())
        ? input.answer.trim().slice(0, 1000) : '';
      const next = quote ? input.nextTopic : input.topic;
      const tailored = next === 'passions' && /interactive|art/i.test(input.answer)
        ? 'What did you enjoy most about bringing the artwork and code together?' : questions[next];
      return { quote, nextQuestion: next ? tailored : '', suggestions: starterReplies[next] ?? [] };
    }
    if (name === 'options') return optionFixtures(input.profile);
    if (name === 'roadmap') {
      const first = experiments[input.option.title] ?? 'Write one small question about your direction and design a free experiment to explore it.';
      return {
        summary: 'Try a small experiment first, then use what you learn to decide whether to explore further.',
        steps: [
          step(first, 'near'),
          step('Ask a peer or tutor to review what you tried and note what you want to learn next.', 'near'),
          step('Turn the experiment into a small project or reflection that shows what you learned.', 'later'),
          step('Discuss typical routes into this direction with your university careers service.', 'later'),
        ],
      };
    }
    const freeOnly = requiresFreeSteps(input.profile);
    const steps = input.steps.filter(item => !freeOnly || ['free', 'funded'].includes(item.cost)).slice(0, 4)
      .map(item => ({ ...step(item.text, item.phase, item.cost), existingId: item.id }));
    if (!steps.some(item => item.phase === 'near')) steps.push(step('Choose one small experiment you can do with tools you already have.', 'near'));
    if (!steps.some(item => item.phase === 'later')) steps.push(step('Reflect on the experiment and decide whether to continue exploring this direction.', 'later'));
    const research = /research|usability/i.test(input.request);
    const replacement = research
      ? 'Write one research question and plan a small observation or usability exercise.'
      : 'Choose a 30-minute activity and put it into a time you can manage this week.';
    const first = steps.findIndex(item => item.phase === 'near');
    steps[first] = step(replacement, 'near');
    return { summary: research ? 'Start by exploring the research side of this direction.' : 'Start with one manageable activity and build from what you learn.', steps };
  },
};
