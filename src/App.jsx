import { useMemo, useState } from 'react'
import heroImg from './assets/hero.png'
import './App.css'

const STORAGE_KEY = 'study-portal-pack'

const SAMPLE_NOTES = `Operating systems manage hardware resources, run application programs, and provide services such as file management, scheduling, memory management, security, and device control. A process is a program in execution. The scheduler decides which process uses the CPU next. Virtual memory gives each process a large private address space by mapping virtual addresses to physical memory. Deadlock happens when processes wait forever because each one holds a resource needed by another process.`

const STOP_WORDS = new Set([
  'about',
  'after',
  'again',
  'also',
  'among',
  'being',
  'between',
  'could',
  'during',
  'early',
  'every',
  'first',
  'found',
  'from',
  'have',
  'into',
  'known',
  'later',
  'made',
  'many',
  'more',
  'most',
  'only',
  'other',
  'over',
  'such',
  'than',
  'that',
  'their',
  'there',
  'these',
  'this',
  'through',
  'under',
  'used',
  'uses',
  'using',
  'were',
  'when',
  'where',
  'which',
  'while',
  'with',
  'would',
])

const initialPack = {
  topic: '',
  course: '',
  level: 'Exam prep',
  generatedAt: '',
  materials: [],
  questions: [],
  flashcards: [],
}

function App() {
  const savedPack = useMemo(() => loadSavedPack(), [])
  const [topic, setTopic] = useState(savedPack.topic || '')
  const [course, setCourse] = useState(savedPack.course || '')
  const [level, setLevel] = useState(savedPack.level || 'Exam prep')
  const [customNotes, setCustomNotes] = useState('')
  const [pack, setPack] = useState(savedPack)
  const [isLoading, setIsLoading] = useState(false)
  const [message, setMessage] = useState('')
  const [cardIndex, setCardIndex] = useState(0)
  const [showAnswer, setShowAnswer] = useState(false)
  const [knownCards, setKnownCards] = useState({})

  const totalMaterials = pack.materials.length
  const totalQuestions = pack.questions.length
  const totalCards = pack.flashcards.length
  const activeCard = pack.flashcards[cardIndex]
  const knownCount = Object.values(knownCards).filter(Boolean).length
  const canGenerate = topic.trim().length > 1 || customNotes.trim().length > 30

  async function handleGenerate(event) {
    event.preventDefault()
    if (!canGenerate || isLoading) return

    setIsLoading(true)
    setMessage('Finding useful material and building your study pack...')
    setShowAnswer(false)
    setKnownCards({})

    const nextTopic = topic.trim() || guessTopic(customNotes)
    const nextCourse = course.trim() || 'General study'

    try {
      const materials = await buildMaterials({
        topic: nextTopic,
        course: nextCourse,
        level,
        customNotes,
      })
      const questions = buildQuestionBank(materials, nextTopic, level)
      const flashcards = buildFlashcards(materials, nextTopic)
      const nextPack = {
        topic: nextTopic,
        course: nextCourse,
        level,
        generatedAt: new Date().toISOString(),
        materials,
        questions,
        flashcards,
      }

      localStorage.setItem(STORAGE_KEY, JSON.stringify(nextPack))
      setPack(nextPack)
      setCardIndex(0)
      setMessage(
        `Ready: ${materials.length} material sources, ${questions.length} questions, and ${flashcards.length} flashcards.`,
      )
    } catch (error) {
      setMessage(error.message)
    } finally {
      setIsLoading(false)
    }
  }

  function handleUseSample() {
    setTopic('Operating Systems')
    setCourse('Computer Science')
    setLevel('Exam prep')
    setCustomNotes(SAMPLE_NOTES)
    setMessage('Sample topic added. Build the study pack when you are ready.')
  }

  function handleReset() {
    localStorage.removeItem(STORAGE_KEY)
    setTopic('')
    setCourse('')
    setLevel('Exam prep')
    setCustomNotes('')
    setPack(initialPack)
    setCardIndex(0)
    setShowAnswer(false)
    setKnownCards({})
    setMessage('')
  }

  function moveCard(direction) {
    if (!totalCards) return
    setCardIndex((current) => {
      const nextIndex = (current + direction + totalCards) % totalCards
      return nextIndex
    })
    setShowAnswer(false)
  }

  function toggleKnown(cardId) {
    setKnownCards((current) => ({
      ...current,
      [cardId]: !current[cardId],
    }))
  }

  function downloadPack() {
    const payload = JSON.stringify(pack, null, 2)
    const blob = new Blob([payload], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `${slugify(pack.topic || 'study-pack')}.json`
    link.click()
    URL.revokeObjectURL(url)
  }

  return (
    <main className="app-shell">
      <header className="topbar">
        <div className="brand-block">
          <img src={heroImg} alt="" className="brand-art" />
          <div>
            <p className="eyebrow">Study Portal</p>
            <h1>Build notes, questions, and flashcards from any subject.</h1>
          </div>
        </div>
        <nav className="quick-links" aria-label="Study sections">
          <a href="#materials">Materials</a>
          <a href="#question-bank">Question Bank</a>
          <a href="#flashcards">Flashcards</a>
        </nav>
      </header>

      <section className="builder-grid" aria-label="Study pack builder">
        <form className="builder-panel" onSubmit={handleGenerate}>
          <div className="field-row">
            <label>
              Topic or subject
              <input
                value={topic}
                onChange={(event) => setTopic(event.target.value)}
                placeholder="e.g. Thermodynamics, DBMS, Photosynthesis"
              />
            </label>
            <label>
              Course
              <input
                value={course}
                onChange={(event) => setCourse(event.target.value)}
                placeholder="e.g. B.Tech CSE, Grade 12 Biology"
              />
            </label>
            <label>
              Level
              <select value={level} onChange={(event) => setLevel(event.target.value)}>
                <option>Beginner</option>
                <option>Exam prep</option>
                <option>Intermediate</option>
                <option>Advanced</option>
              </select>
            </label>
          </div>

          <label>
            Paste syllabus or class notes
            <textarea
              value={customNotes}
              onChange={(event) => setCustomNotes(event.target.value)}
              placeholder="Optional, but useful. Paste your syllabus, textbook paragraph, or teacher notes here."
            />
          </label>

          <div className="form-actions">
            <button type="submit" disabled={!canGenerate || isLoading}>
              {isLoading ? 'Building...' : 'Build Study Pack'}
            </button>
            <button type="button" className="secondary-button" onClick={handleUseSample}>
              Try Sample
            </button>
            <button type="button" className="ghost-button" onClick={handleReset}>
              Reset
            </button>
          </div>
          {message && <p className="status-line">{message}</p>}
        </form>

        <aside className="brief-panel" aria-label="Current study pack summary">
          <p className="eyebrow">Current Pack</p>
          <h2>{pack.topic || 'No topic yet'}</h2>
          <div className="metric-grid">
            <Stat label="Sources" value={totalMaterials} />
            <Stat label="Questions" value={totalQuestions} />
            <Stat label="Cards" value={totalCards} />
          </div>
          <p className="muted">
            The app pulls public reference material, blends in your own notes, and turns
            the result into revision tools in one pass.
          </p>
          <button type="button" className="secondary-button wide" onClick={downloadPack} disabled={!totalMaterials}>
            Export Pack
          </button>
        </aside>
      </section>

      <section className="feature-section" id="materials">
        <SectionHeading
          label="Feature 1"
          title="Notes and Material"
          text="Fetched references and clean revision notes for the selected course or topic."
        />
        {totalMaterials ? (
          <div className="material-grid">
            {pack.materials.map((material) => (
              <article className="material-card" key={material.id}>
                <div className="card-kicker">
                  <span>{material.type}</span>
                  <span>{material.source}</span>
                </div>
                <h3>{material.title}</h3>
                <p>{material.summary}</p>
                <ul>
                  {material.bullets.map((bullet) => (
                    <li key={bullet}>{bullet}</li>
                  ))}
                </ul>
                {material.url && (
                  <a href={material.url} target="_blank" rel="noreferrer">
                    Open source
                  </a>
                )}
              </article>
            ))}
          </div>
        ) : (
          <EmptyState text="Enter a topic or paste notes, then build a study pack." />
        )}
      </section>

      <section className="feature-section" id="question-bank">
        <SectionHeading
          label="Feature 2"
          title="Question Bank"
          text="Auto-generated practice questions with answers and difficulty tags."
        />
        {totalQuestions ? (
          <div className="question-list">
            {pack.questions.map((question, index) => (
              <details className="question-item" key={question.id}>
                <summary>
                  <span className="question-number">{String(index + 1).padStart(2, '0')}</span>
                  <span>{question.prompt}</span>
                  <span className="pill">{question.type}</span>
                </summary>
                {question.options.length > 0 && (
                  <ol className="option-list">
                    {question.options.map((option) => (
                      <li key={option}>{option}</li>
                    ))}
                  </ol>
                )}
                <div className="answer-box">
                  <strong>Answer:</strong> {question.answer}
                </div>
              </details>
            ))}
          </div>
        ) : (
          <EmptyState text="Questions appear after your materials are ready." />
        )}
      </section>

      <section className="feature-section flashcard-section" id="flashcards">
        <SectionHeading
          label="Feature 3"
          title="Flashcards"
          text="Flip through the deck, mark cards you know, and revise weak areas quickly."
        />
        {activeCard ? (
          <div className="flashcard-layout">
            <article className={`flashcard ${showAnswer ? 'is-flipped' : ''}`}>
              <p className="card-count">
                Card {cardIndex + 1} of {totalCards}
              </p>
              <h3>{showAnswer ? activeCard.backTitle : activeCard.front}</h3>
              <p>{showAnswer ? activeCard.back : activeCard.hint}</p>
            </article>
            <div className="flashcard-controls">
              <button type="button" className="secondary-button" onClick={() => moveCard(-1)}>
                Previous
              </button>
              <button type="button" onClick={() => setShowAnswer((current) => !current)}>
                {showAnswer ? 'Show Front' : 'Reveal Answer'}
              </button>
              <button type="button" className="secondary-button" onClick={() => moveCard(1)}>
                Next
              </button>
              <button type="button" className="ghost-button" onClick={() => toggleKnown(activeCard.id)}>
                {knownCards[activeCard.id] ? 'Marked Known' : 'Mark Known'}
              </button>
            </div>
            <div className="progress-track" aria-label="Flashcard progress">
              <span style={{ width: `${totalCards ? (knownCount / totalCards) * 100 : 0}%` }} />
            </div>
            <p className="muted">
              {knownCount} of {totalCards} cards marked known.
            </p>
          </div>
        ) : (
          <EmptyState text="Flashcards appear after the question bank is generated." />
        )}
      </section>
    </main>
  )
}

function Stat({ label, value }) {
  return (
    <div className="stat">
      <strong>{value}</strong>
      <span>{label}</span>
    </div>
  )
}

function SectionHeading({ label, title, text }) {
  return (
    <div className="section-heading">
      <p className="eyebrow">{label}</p>
      <h2>{title}</h2>
      <p>{text}</p>
    </div>
  )
}

function EmptyState({ text }) {
  return (
    <div className="empty-state">
      <p>{text}</p>
    </div>
  )
}

async function buildMaterials({ topic, course, level, customNotes }) {
  const material = []

  if (customNotes.trim()) {
    material.push(createMaterialFromText({
      id: 'personal-notes',
      title: `${topic} personal notes`,
      text: customNotes,
      type: 'Uploaded notes',
      source: course,
    }))
  }

  try {
    const fetched = await fetchWikipediaMaterials(topic, course)
    material.push(...fetched)
  } catch {
    material.push(createFallbackMaterial(topic, course, level, customNotes))
  }

  if (!material.length) {
    material.push(createFallbackMaterial(topic, course, level, customNotes))
  }

  return material.slice(0, 6)
}

async function fetchWikipediaMaterials(topic, course) {
  const searchTerm = topic.trim() || course.trim()
  const exactPage = await fetchWikipediaPageByTitle(searchTerm)
  const exactIds = new Set(exactPage ? [exactPage.id] : [])
  const searchUrl = new URL('https://en.wikipedia.org/w/api.php')
  searchUrl.search = new URLSearchParams({
    action: 'query',
    format: 'json',
    list: 'search',
    origin: '*',
    srlimit: '5',
    srsearch: searchTerm,
  }).toString()

  const searchResponse = await fetch(searchUrl)
  if (!searchResponse.ok) {
    throw new Error('Reference search failed.')
  }
  const searchData = await searchResponse.json()
  const results = searchData.query?.search || []
  if (!results.length) {
    if (exactPage) return [
      createMaterialFromText({
        id: exactPage.id,
        title: exactPage.title,
        text: exactPage.extract,
        type: 'Core reference',
        source: exactPage.source,
        url: exactPage.url,
      }),
    ]
    throw new Error('No public references found.')
  }

  const pageIds = results
    .map((result) => result.pageid)
    .filter((pageId) => !exactIds.has(`wiki-${pageId}`))
    .join('|')
  const relatedPages = pageIds ? await fetchWikipediaPagesByIds(pageIds) : []

  return [exactPage, ...relatedPages]
    .filter(Boolean)
    .map((page, index) =>
      createMaterialFromText({
        id: page.id,
        title: page.title,
        text: page.extract,
        type: index === 0 ? 'Core reference' : 'Related material',
        source: page.source || 'Wikipedia',
        url: page.url,
      }),
    )
}

async function fetchWikipediaPageByTitle(topic) {
  const detailsUrl = new URL('https://en.wikipedia.org/w/api.php')
  detailsUrl.search = new URLSearchParams({
    action: 'query',
    exintro: '0',
    explaintext: '1',
    exsentences: '8',
    format: 'json',
    inprop: 'url',
    origin: '*',
    prop: 'extracts|info',
    redirects: '1',
    titles: topic,
  }).toString()

  const response = await fetch(detailsUrl)
  if (!response.ok) {
    return null
  }
  const data = await response.json()
  const page = Object.values(data.query?.pages || {}).find((item) => item.extract)
  if (!page || page.missing) {
    return null
  }

  return {
    id: `wiki-${page.pageid}`,
    title: page.title,
    extract: page.extract,
    source: 'Wikipedia',
    url: page.fullurl,
  }
}

async function fetchWikipediaPagesByIds(pageIds) {
  const detailsUrl = new URL('https://en.wikipedia.org/w/api.php')
  detailsUrl.search = new URLSearchParams({
    action: 'query',
    exintro: '0',
    explaintext: '1',
    exsentences: '8',
    format: 'json',
    inprop: 'url',
    origin: '*',
    pageids: pageIds,
    prop: 'extracts|info',
  }).toString()

  const detailsResponse = await fetch(detailsUrl)
  if (!detailsResponse.ok) {
    throw new Error('Reference details failed.')
  }
  const detailsData = await detailsResponse.json()
  const pages = Object.values(detailsData.query?.pages || {})

  return pages
    .filter((page) => page.extract)
    .map((page) => ({
        id: `wiki-${page.pageid}`,
        title: page.title,
        text: page.extract,
        extract: page.extract,
        source: 'Wikipedia',
        url: page.fullurl,
    }))
}

function createMaterialFromText({ id, title, text, type, source, url = '' }) {
  const cleanText = cleanContent(text)
  const sentences = splitSentences(cleanText)
  const summary = summarize(sentences, cleanText)
  const bullets = sentences.slice(1, 6).map((sentence) => trimSentence(sentence, 180))

  return {
    id,
    title,
    type,
    source,
    url,
    summary,
    bullets: bullets.length ? bullets : [summary],
    concepts: extractKeywords(cleanText, 8),
    text: cleanText,
  }
}

function createFallbackMaterial(topic, course, level, customNotes) {
  const baseText =
    customNotes.trim() ||
    `${topic} is an important topic in ${course}. To revise it, identify definitions, core principles, processes, examples, formulas, limitations, and common exam traps. At the ${level} level, learners should connect each concept to at least one application and one practice question.`

  return createMaterialFromText({
    id: 'study-outline',
    title: `${topic} study outline`,
    text: baseText,
    type: 'Generated outline',
    source: 'Offline builder',
  })
}

function buildQuestionBank(materials, topic, level) {
  const sourceText = materials.map((material) => material.text).join(' ')
  const sentences = splitSentences(sourceText)
  const concepts = unique([
    ...materials.flatMap((material) => material.concepts),
    ...extractKeywords(sourceText, 12),
  ]).slice(0, 12)

  return concepts.map((concept, index) => {
    const answer = findBestSentence(sentences, concept) || `Review the material related to ${concept}.`
    const type = index % 3 === 0 ? 'MCQ' : index % 3 === 1 ? 'Short answer' : 'Application'
    const options =
      type === 'MCQ'
        ? buildOptions(answer, sentences, concept)
        : []

    return {
      id: `question-${concept}-${index}`,
      type,
      difficulty: level,
      prompt: buildPrompt(type, concept, topic),
      answer: trimSentence(answer, 260),
      options,
    }
  })
}

function buildFlashcards(materials, topic) {
  const sourceText = materials.map((material) => material.text).join(' ')
  const sentences = splitSentences(sourceText)
  const concepts = unique([
    ...materials.flatMap((material) => material.concepts),
    ...extractKeywords(sourceText, 14),
  ]).slice(0, 14)

  return concepts.map((concept, index) => {
    const answer = findBestSentence(sentences, concept) || `Review how ${concept} connects to ${topic}.`
    return {
      id: `card-${concept}-${index}`,
      front: `What should you remember about ${titleCase(concept)}?`,
      hint: `Think about its role in ${topic}.`,
      backTitle: titleCase(concept),
      back: trimSentence(answer, 260),
    }
  })
}

function buildPrompt(type, concept, topic) {
  if (type === 'MCQ') {
    return `Which statement best explains ${titleCase(concept)} in ${topic}?`
  }
  if (type === 'Application') {
    return `How would you use ${titleCase(concept)} while solving a ${topic} problem?`
  }
  return `Explain ${titleCase(concept)} in the context of ${topic}.`
}

function buildOptions(answer, sentences, concept) {
  const distractors = sentences
    .filter((sentence) => !sentence.toLowerCase().includes(concept.toLowerCase()))
    .map((sentence) => trimSentence(sentence, 150))
    .filter((sentence) => sentence.length > 40)

  return shuffle(unique([trimSentence(answer, 150), ...distractors]).slice(0, 4))
}

function findBestSentence(sentences, concept) {
  const lowerConcept = concept.toLowerCase()
  return sentences.find((sentence) => sentence.toLowerCase().includes(lowerConcept)) || sentences[0]
}

function extractKeywords(text, limit) {
  const counts = new Map()
  const words = cleanContent(text)
    .toLowerCase()
    .match(/[a-z][a-z-]{3,}/g) || []

  words.forEach((word) => {
    const cleanWord = word.replace(/^-|-$/g, '')
    if (!STOP_WORDS.has(cleanWord) && cleanWord.length > 3) {
      counts.set(cleanWord, (counts.get(cleanWord) || 0) + 1)
    }
  })

  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([word]) => word)
    .slice(0, limit)
}

function splitSentences(text) {
  return cleanContent(text)
    .split(/(?<=[.!?])\s+/)
    .map((sentence) => sentence.trim())
    .filter((sentence) => sentence.length > 35)
}

function summarize(sentences, fallback) {
  return trimSentence(sentences[0] || fallback || 'Study material is ready for revision.', 260)
}

function cleanContent(text) {
  return String(text || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function trimSentence(sentence, maxLength) {
  if (sentence.length <= maxLength) return sentence
  return `${sentence.slice(0, maxLength - 1).trim()}...`
}

function titleCase(value) {
  return value
    .split(/[\s-]+/)
    .filter(Boolean)
    .map((part) => `${part.charAt(0).toUpperCase()}${part.slice(1)}`)
    .join(' ')
}

function unique(items) {
  return [...new Set(items.filter(Boolean))]
}

function shuffle(items) {
  return [...items].sort(() => Math.random() - 0.5)
}

function slugify(value) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
}

function guessTopic(notes) {
  return titleCase(extractKeywords(notes, 1)[0] || 'Study Topic')
}

function loadSavedPack() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    return saved ? JSON.parse(saved) : initialPack
  } catch {
    return initialPack
  }
}

export default App
