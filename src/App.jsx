import { useMemo, useState } from 'react'
import JSZip from 'jszip'
import * as pdfjsLib from 'pdfjs-dist'
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.mjs?url'
import heroImg from './assets/hero.png'
import './App.css'

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl

const STORAGE_KEY = 'study-portal-pack-v2'

const SECTIONS = [
  {
    id: 'materials',
    title: 'Material / Notes',
    label: 'Notes',
    description: 'Clean study notes from pasted text or uploaded files.',
    button: 'Generate Notes',
  },
  {
    id: 'questions',
    title: 'Question Bank',
    label: 'Questions',
    description: 'Practice questions built from the same source content.',
    button: 'Generate Questions',
  },
  {
    id: 'flashcards',
    title: 'Flashcards',
    label: 'Cards',
    description: 'A focused deck for fast revision.',
    button: 'Generate Flashcards',
  },
]

const SAMPLE_NOTES = `Operating systems manage hardware resources, run application programs, and provide services such as file management, scheduling, memory management, security, and device control. A process is a program in execution. The scheduler decides which process uses the CPU next. Virtual memory gives each process a large private address space by mapping virtual addresses to physical memory. Deadlock happens when processes wait forever because each one holds a resource needed by another process.`

const STOP_WORDS = new Set([
  'about',
  'after',
  'again',
  'also',
  'among',
  'being',
  'between',
  'course',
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
  'notes',
  'only',
  'other',
  'over',
  'same',
  'should',
  'study',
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
  sourceNames: [],
  materials: [],
  questions: [],
  flashcards: [],
}

function App() {
  const savedPack = useMemo(() => loadSavedPack(), [])
  const [activeSection, setActiveSection] = useState('materials')
  const [topic, setTopic] = useState(savedPack.topic || '')
  const [course, setCourse] = useState(savedPack.course || '')
  const [level, setLevel] = useState(savedPack.level || 'Exam prep')
  const [customNotes, setCustomNotes] = useState('')
  const [sourceFiles, setSourceFiles] = useState([])
  const [pack, setPack] = useState(savedPack)
  const [isLoading, setIsLoading] = useState(false)
  const [isReadingFiles, setIsReadingFiles] = useState(false)
  const [message, setMessage] = useState('')
  const [cardIndex, setCardIndex] = useState(0)
  const [showAnswer, setShowAnswer] = useState(false)
  const [knownCards, setKnownCards] = useState({})

  const activeConfig = SECTIONS.find((section) => section.id === activeSection)
  const sourceText = useMemo(
    () =>
      [customNotes, ...sourceFiles.map((file) => file.text)]
        .filter((value) => value.trim())
        .join('\n\n'),
    [customNotes, sourceFiles],
  )
  const sourceWordCount = countWords(sourceText)
  const totalMaterials = pack.materials.length
  const totalQuestions = pack.questions.length
  const totalCards = pack.flashcards.length
  const activeCard = pack.flashcards[cardIndex]
  const knownCount = Object.values(knownCards).filter(Boolean).length
  const canGenerate = topic.trim().length > 1 || sourceText.trim().length > 60

  async function handleGenerate(event) {
    event.preventDefault()
    if (!canGenerate || isLoading || isReadingFiles) return

    setIsLoading(true)
    setMessage('Building from your source content...')
    setShowAnswer(false)
    setKnownCards({})

    const nextTopic = topic.trim() || guessTopic(sourceText)
    const nextCourse = course.trim() || 'General study'

    try {
      const materials = await buildMaterials({
        topic: nextTopic,
        course: nextCourse,
        level,
        sourceText,
      })
      const questions = buildQuestionBank(materials, nextTopic, level)
      const flashcards = buildFlashcards(materials, nextTopic)
      const nextPack = {
        topic: nextTopic,
        course: nextCourse,
        level,
        generatedAt: new Date().toISOString(),
        sourceNames: sourceFiles.map((file) => file.name),
        materials,
        questions,
        flashcards,
      }

      localStorage.setItem(STORAGE_KEY, JSON.stringify(nextPack))
      setPack(nextPack)
      setCardIndex(0)
      setMessage(
        `Ready: ${materials.length} note sections, ${questions.length} questions, ${flashcards.length} flashcards.`,
      )
    } catch (error) {
      setMessage(error.message)
    } finally {
      setIsLoading(false)
    }
  }

  async function handleFiles(event) {
    const files = Array.from(event.target.files || [])
    if (!files.length) return

    setIsReadingFiles(true)
    setMessage(`Reading ${files.length} file${files.length > 1 ? 's' : ''}...`)

    const parsedFiles = []
    const failedFiles = []

    for (const file of files) {
      try {
        parsedFiles.push(await parseStudyFile(file))
      } catch (error) {
        failedFiles.push(`${file.name}: ${error.message}`)
      }
    }

    if (parsedFiles.length) {
      setSourceFiles((current) => [...current, ...parsedFiles])
    }

    const successText = parsedFiles.length
      ? `${parsedFiles.length} file${parsedFiles.length > 1 ? 's' : ''} added.`
      : 'No readable text was found.'
    const failureText = failedFiles.length
      ? ` ${failedFiles.length} file${failedFiles.length > 1 ? 's' : ''} could not be read clearly.`
      : ''

    setMessage(`${successText}${failureText}`)
    setIsReadingFiles(false)
    event.target.value = ''
  }

  function handleUseSample() {
    setTopic('Operating Systems')
    setCourse('Computer Science')
    setLevel('Exam prep')
    setCustomNotes(SAMPLE_NOTES)
    setSourceFiles([])
    setMessage('Sample notes added. Generate any section from the sidebar.')
  }

  function handleReset() {
    localStorage.removeItem(STORAGE_KEY)
    setTopic('')
    setCourse('')
    setLevel('Exam prep')
    setCustomNotes('')
    setSourceFiles([])
    setPack(initialPack)
    setCardIndex(0)
    setShowAnswer(false)
    setKnownCards({})
    setMessage('')
  }

  function removeSourceFile(fileId) {
    setSourceFiles((current) => current.filter((file) => file.id !== fileId))
  }

  function moveCard(direction) {
    if (!totalCards) return
    setCardIndex((current) => (current + direction + totalCards) % totalCards)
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
    <main className="portal-shell">
      <aside className="sidebar" aria-label="Study portal navigation">
        <div className="sidebar-brand">
          <img src={heroImg} alt="" />
          <div>
            <p>Study Portal</p>
            <strong>{pack.topic || 'New pack'}</strong>
          </div>
        </div>

        <nav className="section-nav">
          {SECTIONS.map((section) => (
            <button
              type="button"
              key={section.id}
              className={activeSection === section.id ? 'is-active' : ''}
              onClick={() => setActiveSection(section.id)}
            >
              <span>{section.title}</span>
              <small>{getSectionCount(section.id, pack)}</small>
            </button>
          ))}
        </nav>

        <div className="sidebar-summary">
          <Metric label="Notes" value={totalMaterials} />
          <Metric label="Questions" value={totalQuestions} />
          <Metric label="Cards" value={totalCards} />
        </div>

        <button type="button" className="quiet-button" onClick={downloadPack} disabled={!totalMaterials}>
          Export Pack
        </button>
      </aside>

      <section className="workspace">
        <header className="workspace-header">
          <p className="eyebrow">{activeConfig.label}</p>
          <h1>{activeConfig.title}</h1>
          <p>{activeConfig.description}</p>
        </header>

        <StudyInput
          topic={topic}
          course={course}
          level={level}
          customNotes={customNotes}
          sourceFiles={sourceFiles}
          sourceWordCount={sourceWordCount}
          buttonLabel={activeConfig.button}
          canGenerate={canGenerate}
          isLoading={isLoading}
          isReadingFiles={isReadingFiles}
          onTopicChange={setTopic}
          onCourseChange={setCourse}
          onLevelChange={setLevel}
          onNotesChange={setCustomNotes}
          onFiles={handleFiles}
          onRemoveFile={removeSourceFile}
          onGenerate={handleGenerate}
          onUseSample={handleUseSample}
          onReset={handleReset}
        />

        {message && <p className="status-line">{message}</p>}

        {activeSection === 'materials' && <MaterialsView materials={pack.materials} />}
        {activeSection === 'questions' && <QuestionBankView questions={pack.questions} />}
        {activeSection === 'flashcards' && (
          <FlashcardsView
            activeCard={activeCard}
            cardIndex={cardIndex}
            totalCards={totalCards}
            knownCards={knownCards}
            knownCount={knownCount}
            showAnswer={showAnswer}
            onMoveCard={moveCard}
            onToggleAnswer={() => setShowAnswer((current) => !current)}
            onToggleKnown={toggleKnown}
          />
        )}
      </section>
    </main>
  )
}

function StudyInput({
  topic,
  course,
  level,
  customNotes,
  sourceFiles,
  sourceWordCount,
  buttonLabel,
  canGenerate,
  isLoading,
  isReadingFiles,
  onTopicChange,
  onCourseChange,
  onLevelChange,
  onNotesChange,
  onFiles,
  onRemoveFile,
  onGenerate,
  onUseSample,
  onReset,
}) {
  return (
    <form className="input-panel" onSubmit={onGenerate}>
      <div className="compact-fields">
        <label>
          Topic
          <input
            value={topic}
            onChange={(event) => onTopicChange(event.target.value)}
            placeholder="DBMS, Thermodynamics, Photosynthesis"
          />
        </label>
        <label>
          Course
          <input
            value={course}
            onChange={(event) => onCourseChange(event.target.value)}
            placeholder="B.Tech CSE, Grade 12 Biology"
          />
        </label>
        <label>
          Level
          <select value={level} onChange={(event) => onLevelChange(event.target.value)}>
            <option>Beginner</option>
            <option>Exam prep</option>
            <option>Intermediate</option>
            <option>Advanced</option>
          </select>
        </label>
      </div>

      <label>
        Paste notes
        <textarea
          value={customNotes}
          onChange={(event) => onNotesChange(event.target.value)}
          placeholder="Paste class notes, textbook text, syllabus points, or lecture transcript."
        />
      </label>

      <div className="file-row">
        <label className="file-drop">
          <span>Upload PDF, DOCX, PPTX, TXT, or other files</span>
          <input type="file" multiple onChange={onFiles} />
        </label>
        <div className="source-meter">
          <strong>{sourceWordCount}</strong>
          <span>source words</span>
        </div>
      </div>

      {sourceFiles.length > 0 && (
        <ul className="file-list">
          {sourceFiles.map((file) => (
            <li key={file.id}>
              <span>{file.name}</span>
              <small>{file.words} words</small>
              <button type="button" onClick={() => onRemoveFile(file.id)} aria-label={`Remove ${file.name}`}>
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="form-actions">
        <button type="submit" disabled={!canGenerate || isLoading || isReadingFiles}>
          {isLoading ? 'Generating...' : buttonLabel}
        </button>
        <button type="button" className="secondary-button" onClick={onUseSample}>
          Sample
        </button>
        <button type="button" className="quiet-button" onClick={onReset}>
          Reset
        </button>
      </div>
    </form>
  )
}

function MaterialsView({ materials }) {
  if (!materials.length) {
    return <EmptyState text="Add text or upload a file, then generate notes." />
  }

  return (
    <section className="result-panel" aria-label="Generated notes">
      <div className="material-list">
        {materials.map((material) => (
          <article className="material-item" key={material.id}>
            <div className="item-topline">
              <span>{material.type}</span>
              <span>{material.source}</span>
            </div>
            <h2>{material.title}</h2>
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
    </section>
  )
}

function QuestionBankView({ questions }) {
  if (!questions.length) {
    return <EmptyState text="Generate a study pack to see relevant questions here." />
  }

  return (
    <section className="result-panel" aria-label="Generated question bank">
      <div className="question-list">
        {questions.map((question, index) => (
          <details className="question-item" key={question.id}>
            <summary>
              <span>{String(index + 1).padStart(2, '0')}</span>
              <strong>{question.prompt}</strong>
              <small>{question.type}</small>
            </summary>
            {question.options.length > 0 && (
              <ol>
                {question.options.map((option) => (
                  <li key={option}>{option}</li>
                ))}
              </ol>
            )}
            <p>
              <strong>Answer:</strong> {question.answer}
            </p>
          </details>
        ))}
      </div>
    </section>
  )
}

function FlashcardsView({
  activeCard,
  cardIndex,
  totalCards,
  knownCards,
  knownCount,
  showAnswer,
  onMoveCard,
  onToggleAnswer,
  onToggleKnown,
}) {
  if (!activeCard) {
    return <EmptyState text="Generate a study pack to create flashcards." />
  }

  return (
    <section className="result-panel flashcard-panel" aria-label="Generated flashcards">
      <article className="flashcard">
        <p>
          Card {cardIndex + 1} of {totalCards}
        </p>
        <h2>{showAnswer ? activeCard.backTitle : activeCard.front}</h2>
        <span>{showAnswer ? activeCard.back : activeCard.hint}</span>
      </article>

      <div className="flashcard-controls">
        <button type="button" className="secondary-button" onClick={() => onMoveCard(-1)}>
          Previous
        </button>
        <button type="button" onClick={onToggleAnswer}>
          {showAnswer ? 'Show Prompt' : 'Reveal Answer'}
        </button>
        <button type="button" className="secondary-button" onClick={() => onMoveCard(1)}>
          Next
        </button>
        <button type="button" className="quiet-button" onClick={() => onToggleKnown(activeCard.id)}>
          {knownCards[activeCard.id] ? 'Marked Known' : 'Mark Known'}
        </button>
      </div>

      <div className="progress-track" aria-label="Flashcard progress">
        <span style={{ width: `${totalCards ? (knownCount / totalCards) * 100 : 0}%` }} />
      </div>
      <p className="muted">
        {knownCount} of {totalCards} cards marked known.
      </p>
    </section>
  )
}

function Metric({ label, value }) {
  return (
    <div className="metric">
      <strong>{value}</strong>
      <span>{label}</span>
    </div>
  )
}

function EmptyState({ text }) {
  return (
    <section className="empty-state">
      <p>{text}</p>
    </section>
  )
}

async function parseStudyFile(file) {
  const lowerName = file.name.toLowerCase()
  const arrayBuffer = await file.arrayBuffer()
  let text

  if (lowerName.endsWith('.pdf')) {
    text = await extractPdfText(arrayBuffer)
  } else if (/\.(docx|pptx|xlsx)$/.test(lowerName)) {
    text = await extractOfficeText(arrayBuffer, lowerName)
  } else {
    text = await file.text()
  }

  const cleanText = cleanContent(text)
  if (cleanText.length < 40) {
    throw new Error('not enough readable text')
  }

  return {
    id: `${file.name}-${file.lastModified}-${file.size}`,
    name: file.name,
    text: cleanText,
    words: countWords(cleanText),
  }
}

async function extractPdfText(arrayBuffer) {
  const pdf = await pdfjsLib.getDocument({ data: new Uint8Array(arrayBuffer) }).promise
  const pages = []

  for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
    const page = await pdf.getPage(pageNumber)
    const content = await page.getTextContent()
    pages.push(content.items.map((item) => item.str || '').join(' '))
  }

  await pdf.destroy()
  return pages.join('\n')
}

async function extractOfficeText(arrayBuffer, lowerName) {
  const zip = await JSZip.loadAsync(arrayBuffer)
  const fileNames = Object.keys(zip.files).filter((name) => !zip.files[name].dir)
  const targets = fileNames.filter((name) => {
    if (lowerName.endsWith('.docx')) return name.startsWith('word/') && name.endsWith('.xml')
    if (lowerName.endsWith('.pptx')) return name.startsWith('ppt/slides/') && name.endsWith('.xml')
    if (lowerName.endsWith('.xlsx')) return name.startsWith('xl/') && name.endsWith('.xml')
    return name.endsWith('.xml')
  })
  const xmlTexts = await Promise.all(targets.map((name) => zip.files[name].async('string')))
  return xmlTexts.map(extractXmlText).join('\n')
}

function extractXmlText(xml) {
  const document = new DOMParser().parseFromString(xml, 'application/xml')
  const nodes = Array.from(document.getElementsByTagName('*'))
  const pieces = nodes
    .filter((node) => ['t', 'instrText'].includes(node.localName))
    .map((node) => node.textContent.trim())
    .filter(Boolean)

  if (pieces.length) return pieces.join(' ')
  return xml.replace(/<[^>]+>/g, ' ')
}

async function buildMaterials({ topic, course, level, sourceText }) {
  const cleanSource = cleanContent(sourceText)
  if (cleanSource.length > 60) {
    return createMaterialSections(cleanSource, topic, course)
  }

  const fallbackSource = await fetchExactReference(topic)
  if (fallbackSource) {
    return createMaterialSections(fallbackSource.extract, fallbackSource.title, fallbackSource.source)
  }

  return createMaterialSections(
    `${topic} is an important topic in ${course}. At the ${level} level, focus on definitions, key processes, examples, and exam-ready applications.`,
    topic,
    'Offline outline',
  )
}

async function fetchExactReference(topic) {
  const detailsUrl = new URL('https://en.wikipedia.org/w/api.php')
  detailsUrl.search = new URLSearchParams({
    action: 'query',
    exintro: '0',
    explaintext: '1',
    exsentences: '10',
    format: 'json',
    inprop: 'url',
    origin: '*',
    prop: 'extracts|info',
    redirects: '1',
    titles: topic,
  }).toString()

  const response = await fetch(detailsUrl)
  if (!response.ok) return null

  const data = await response.json()
  const page = Object.values(data.query?.pages || {}).find((item) => item.extract && !item.missing)
  if (!page) return null

  return {
    title: page.title,
    extract: page.extract,
    source: 'Wikipedia',
    url: page.fullurl,
  }
}

function createMaterialSections(text, topic, source) {
  const sentences = uniqueSentences(splitSentences(text))
  const keywords = extractKeywords(text, 16)
  const used = new Set()
  const cards = [
    buildMaterialCard({
      id: 'overview',
      title: `${topic} overview`,
      type: 'Summary',
      source,
      sentences: takeSentences(sentences, used, keywords, 5),
    }),
    buildMaterialCard({
      id: 'key-concepts',
      title: 'Key concepts',
      type: 'Focus notes',
      source,
      sentences: takeSentences(sentences, used, keywords.slice(2), 5),
    }),
    buildMaterialCard({
      id: 'revision-points',
      title: 'Revision points',
      type: 'Exam prep',
      source,
      sentences: takeSentences(sentences, used, keywords.slice(4), 5),
    }),
  ].filter((card) => card.bullets.length)

  return cards.length ? cards : [buildMaterialCard({
    id: 'overview',
    title: `${topic} notes`,
    type: 'Summary',
    source,
    sentences: [cleanContent(text)],
  })]
}

function buildMaterialCard({ id, title, type, source, sentences }) {
  const cleanSentences = uniqueSentences(sentences).slice(0, 5)
  const [summary = '', ...bullets] = cleanSentences

  return {
    id,
    title,
    type,
    source,
    summary: trimSentence(summary, 260),
    bullets: bullets.map((sentence) => trimSentence(sentence, 190)),
    concepts: extractKeywords(cleanSentences.join(' '), 8),
    text: cleanSentences.join(' '),
  }
}

function buildQuestionBank(materials, topic, level) {
  const sourceText = materials.map((material) => material.text).join(' ')
  const facts = selectStudyFacts(sourceText, 12)
  const keywords = extractKeywords(sourceText, 20)

  return facts.map((fact, index) => {
    const concept = findConcept(fact, keywords) || topic
    const preferredType = ['Short answer', 'MCQ', 'Application'][index % 3]
    const options = preferredType === 'MCQ' ? buildOptions(fact, facts) : []
    const type = options.length >= 3 ? preferredType : 'Short answer'

    return {
      id: `question-${index}-${slugify(concept)}`,
      type,
      difficulty: level,
      prompt: buildPrompt(type, concept, topic),
      answer: trimSentence(fact, 280),
      options: type === 'MCQ' ? options : [],
    }
  })
}

function buildFlashcards(materials, topic) {
  const sourceText = materials.map((material) => material.text).join(' ')
  const facts = selectStudyFacts(sourceText, 14)
  const keywords = extractKeywords(sourceText, 24)
  const usedConcepts = new Set()

  return facts.map((fact, index) => {
    const rawConcept = findConcept(fact, keywords.filter((keyword) => !usedConcepts.has(keyword))) || topic
    usedConcepts.add(rawConcept)
    const concept = titleCase(rawConcept)

    return {
      id: `card-${index}-${slugify(rawConcept)}`,
      front: `Recall: ${concept}`,
      hint: `Think about the exact point your notes make about ${concept}.`,
      backTitle: concept,
      back: trimSentence(fact, 280),
    }
  })
}

function buildPrompt(type, concept, topic) {
  const label = titleCase(concept)
  if (type === 'MCQ') return `Which statement best matches ${label}?`
  if (type === 'Application') return `How would you apply ${label} in ${topic}?`
  return `Explain ${label} from the provided notes.`
}

function buildOptions(answer, facts) {
  return uniqueSentences([answer, ...facts.filter((fact) => normalizeText(fact) !== normalizeText(answer))])
    .slice(0, 4)
    .map((option) => trimSentence(option, 150))
}

function selectStudyFacts(text, limit) {
  const sentences = uniqueSentences(splitSentences(text))
  const keywords = extractKeywords(text, 24)

  return sentences
    .map((sentence, index) => ({
      sentence,
      index,
      score: scoreSentence(sentence, keywords),
    }))
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .map((item) => item.sentence)
    .slice(0, limit)
}

function scoreSentence(sentence, keywords) {
  const lowerSentence = sentence.toLowerCase()
  const keywordHits = keywords.filter((keyword) => lowerSentence.includes(keyword)).length
  const lengthBonus = sentence.length >= 70 && sentence.length <= 260 ? 2 : 0
  return keywordHits * 3 + lengthBonus
}

function takeSentences(sentences, used, keywords, count) {
  const ranked = sentences
    .filter((sentence) => !used.has(normalizeText(sentence)))
    .map((sentence, index) => ({
      sentence,
      index,
      score: scoreSentence(sentence, keywords),
    }))
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .slice(0, count)
    .map((item) => item.sentence)

  ranked.forEach((sentence) => used.add(normalizeText(sentence)))
  return ranked
}

function findConcept(sentence, keywords) {
  const lowerSentence = sentence.toLowerCase()
  return keywords.find((keyword) => lowerSentence.includes(keyword))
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
  const sentences = cleanContent(text)
    .split(/(?<=[.!?])\s+|\n+/)
    .map((sentence) => sentence.trim())
    .filter((sentence) => sentence.length > 35)

  if (sentences.length) return sentences

  return cleanContent(text)
    .split(/[,;]\s+/)
    .map((sentence) => sentence.trim())
    .filter((sentence) => sentence.length > 35)
}

function uniqueSentences(sentences) {
  const seen = new Set()
  return sentences.filter((sentence) => {
    const normalized = normalizeText(sentence)
    if (!normalized || seen.has(normalized)) return false
    seen.add(normalized)
    return true
  })
}

function cleanContent(text) {
  return String(text || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function normalizeText(text) {
  return cleanContent(text)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

function trimSentence(sentence, maxLength) {
  if (sentence.length <= maxLength) return sentence
  return `${sentence.slice(0, maxLength - 1).trim()}...`
}

function titleCase(value) {
  return cleanContent(value)
    .split(/[\s-]+/)
    .filter(Boolean)
    .map((part) => `${part.charAt(0).toUpperCase()}${part.slice(1)}`)
    .join(' ')
}

function countWords(text) {
  return cleanContent(text).split(/\s+/).filter(Boolean).length
}

function slugify(value) {
  return cleanContent(value)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
}

function guessTopic(notes) {
  return titleCase(extractKeywords(notes, 1)[0] || 'Study Topic')
}

function getSectionCount(sectionId, pack) {
  if (sectionId === 'materials') return pack.materials.length
  if (sectionId === 'questions') return pack.questions.length
  return pack.flashcards.length
}

function loadSavedPack() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    return saved ? { ...initialPack, ...JSON.parse(saved) } : initialPack
  } catch {
    return initialPack
  }
}

export default App
