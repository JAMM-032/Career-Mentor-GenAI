export const sessionKey = 'career-mentor-session-v1';
export const topics = ['interests', 'passions', 'skills', 'aspirations', 'skills_to_develop'];
export const categories = [...topics, 'constraints'];
export const labels = {
  interests: 'Interests',
  passions: 'Passions',
  skills: 'Skills I have',
  aspirations: 'Aspirations',
  skills_to_develop: 'Skills I want to develop',
  constraints: 'Practical constraints',
};
export const questions = {
  interests: 'What subjects, projects or activities have caught your interest lately?',
  passions: 'Can you tell me about something you enjoyed doing and what made it enjoyable?',
  skills: 'What skills do you already use or feel comfortable with? They can come from coursework, projects, hobbies or work.',
  aspirations: 'What would you like to explore or do more of over the next few years?',
  skills_to_develop: 'What skill would you like to learn or get better at? It can be technical or creative, and you do not need any experience with it yet.',
  constraints: 'Is there anything we should keep in mind when suggesting a plan? For example, not having much time, needing free or low-cost options, limited access to equipment or opportunities, or visa and right-to-work requirements in the UK. You can skip this if none of these apply.',
};
export const starterReplies = {
  interests: ['Creative projects', 'Solving technical problems'],
  passions: ['Making things', 'Finding out how things work'],
  skills: ['Basic Python', 'Explaining ideas to others'],
  aspirations: ['Try research', 'Build practical experience'],
  skills_to_develop: ['Learn Python', 'Get better at presenting ideas'],
  constraints: ['Free options', 'Flexible hours'],
};

export const uid = () => crypto.randomUUID();

export function emptySession() {
  return {
    version: 2,
    messages: [], entries: [], addressed: [], constraintsDone: false,
    pending: null, question: questions.interests, suggestions: starterReplies.interests,
    reviewed: false, options: [], roadmaps: [], history: [], preview: null,
  };
}

export function loadSession(storage) {
  try {
    const saved = JSON.parse(storage.getItem(sessionKey));
    if (saved && Array.isArray(saved.messages) && Array.isArray(saved.entries) &&
        Array.isArray(saved.addressed) && Array.isArray(saved.roadmaps)) {
      if (saved.version !== 2) {
        saved.version = 2;
        const topic = currentTopic(saved);
        if (topic === 'skills_to_develop' && !saved.pending) {
          saved.question = questions[topic];
          saved.suggestions = starterReplies[topic];
        }
      }
      return saved;
    }
  } catch {
    return emptySession();
  }
  return emptySession();
}

export function currentTopic(state, completedTopic) {
  return topics.find(topic => topic !== completedTopic && !state.addressed.some(item => item.topic === topic)) ??
    (state.constraintsDone || completedTopic === 'constraints' ? null : 'constraints');
}

export function requestCareerEvidence(state) {
  state.addressed = state.addressed.filter(item => item.topic !== 'interests');
  state.question = 'What is one project, subject or activity you enjoyed exploring?';
  state.suggestions = [];
  profileChanged(state);
}

export function markTopic(state, topic, skipped) {
  if (topic === 'constraints') state.constraintsDone = true;
  else state.addressed.push({ topic, skipped });
}

export function addHistory(state, description, planId = null) {
  state.history.unshift({ description, planId, date: new Date().toISOString() });
}

export function profileChanged(state) {
  state.reviewed = false;
  state.preview = null;
  state.options = state.options.map(option =>
    option.origin === 'mentor' ? { ...option, stale: true } : option);
}

export function editableOption(option) {
  const { id, title, overview, qualifications, roles, progression } = option;
  return { id, title, overview, qualifications, roles, progression };
}

export function progress(steps) {
  const done = steps.filter(step => step.done).length;
  return { done, total: steps.length, percent: steps.length ? Math.round(done / steps.length * 100) : 0 };
}

export function reconcileSteps(previous, proposed, createId = uid) {
  const available = new Map(previous.map(step => [step.id, step]));
  return proposed.map(step => {
    const match = available.get(step.existingId);
    const same = match && match.text.trim() === step.text.trim() && match.phase === step.phase;
    if (same) available.delete(match.id);
    return {
      id: same ? match.id : createId(), text: step.text, phase: step.phase, cost: step.cost,
      done: same ? match.done : false,
    };
  });
}
