
import { useState } from 'react'
import './App.css'

function App() {
  const [language, setLanguage] = useState('English')
const [formType, setFormType] = useState('')
const [patient, setPatient] = useState(null)
const [formData, setFormData] = useState({
  first_name: '',
  last_name: '',
  email: '',
  gender: 'Female',
  medical_condition: '',
  preferred_language: 'English',
  password: ''
})
const [message, setMessage] = useState('')
const [chatLanguage, setChatLanguage] = useState('')
const [chatInput, setChatInput] = useState('')
const [chatLoading, setChatLoading] = useState(false)

const [messages, setMessages] = useState([
  {
    role: 'assistant',
    text: 'Hello! Welcome to MediCareAI. How can I help you today?'
  }
])
const handleChange = (e) => {
  const { name, value } = e.target
  setFormData((prev) => ({ ...prev, [name]: value }))
}


const handleSubmit = async (e) => {
  e.preventDefault()

  if (formType === 'register') {
    const password = formData.password

    if (
      password.length < 8 ||
      !/[A-Z]/.test(password) ||
      !/[0-9]/.test(password) ||
      !/[^A-Za-z0-9]/.test(password)
    ) {
      setMessage('Please satisfy all password requirements.')
      return
    }
  }

  try {
    const endpoint = formType === 'register' ? 'register' : 'login'

    const payload = formType === 'register'
      ? formData
      : { email: formData.email, password: formData.password }

    const response = await fetch(`http://127.0.0.1:8000/${endpoint}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })

    const result = await response.json()

    if (!response.ok) {
      throw new Error(result.detail || 'Something went wrong')
    }

    setPatient(result.patient)
    setMessage(result.message)
  } catch (error) {
    setMessage(error.message)
  }
}
const sendChatMessage = async (text = chatInput) => {
  const messageText = text.trim()

  if (!messageText || chatLoading) return

  setMessages((prev) => [
    ...prev,
    { role: 'user', text: messageText }
  ])

  setChatInput('')
  setChatLoading(true)

  try {
    const response = await fetch('http://127.0.0.1:8000/chat', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        message: messageText,
      language: chatLanguage || patient?.preferred_language || 'English'
      })
    })

    const result = await response.json()

    if (!response.ok) {
      throw new Error(result.detail || 'Unable to get a response')
    }

    setMessages((prev) => [
      ...prev,
      { role: 'assistant', text: result.reply }
    ])
  } catch (error) {
    setMessages((prev) => [
      ...prev,
      { role: 'assistant', text: error.message }
    ])
  } finally {
    setChatLoading(false)
  }
}

  if (patient) {
  return (
    <div className="dashboard-container">
      <header className="dashboard-header">
        <h2>＋ MediCareAI</h2>
        <button
          className="button button-secondary"
          onClick={() => {
            setPatient(null)
            setMessage('')
            setFormType('login')
          }}
        >
          Logout
        </button>
      </header>

      <section className="dashboard-content">
        <h1>Welcome, {patient.first_name}!</h1>
        <p>Your MediCareAI patient dashboard</p>

        <div className="dashboard-card">
          <h3>Patient Information</h3>
          <p><strong>Name:</strong> {patient.first_name} {patient.last_name}</p>
          <p><strong>Email:</strong> {patient.email}</p>
          <p><strong>Gender:</strong> {patient.gender}</p>
          <p><strong>Medical Condition:</strong> {patient.medical_condition || 'Not provided'}</p>
          <p><strong>Preferred Language:</strong> {patient.preferred_language}</p>
        </div>

        <div className="dashboard-card">
          <h3>Healthcare Assistance</h3>
          <p>Access multilingual healthcare support and assistance.</p>
        </div>
        
<div className="dashboard-card chatbot-card">
  <h2>💬 MediCare AI Health Assistant</h2>
  <p>Ask about your health or upload a document for assistance.</p>

  <div className="chat-language">
    <label>🌐 Chat Language</label>
    <select
      value={chatLanguage || patient?.preferred_language || "English"}
      onChange={(e) => setChatLanguage(e.target.value)}
    >
      <option value="English">English</option>
      <option value="Tamil">தமிழ்</option>
      <option value="Hindi">हिन्दी</option>
      <option value="Telugu">తెలుగు</option>
      <option value="Kannada">ಕನ್ನಡ</option>
      <option value="Malayalam">മലയാളം</option>
    </select>
  </div>

  <div className="chat-quick-actions">
    <button onClick={() => sendChatMessage("Explain my health concern in simple words")}>
      💡 Explain simply
    </button>
    <button onClick={() => sendChatMessage("Translate your previous response into " + (chatLanguage || "English"))}>
      🌐 Translate
    </button>
    <button onClick={() => sendChatMessage("Explain a medicine timetable")}>
      🗓 Medicine timetable
    </button>
    <button onClick={() => sendChatMessage("Give me health precautions")}>
      🛡 Precautions
    </button>
    <button onClick={() => sendChatMessage("Summarize the health information")}>
      ☷ Summarize
    </button>
  </div>

  <div className="chat-window">
    {messages.map((msg, index) => (
      <div
        key={index}
        className={msg.role === "user" ? "user-message" : "bot-message"}
      >
        {msg.text}
      </div>
    ))}

    {chatLoading && (
      <div className="bot-message">
        MediCareAI is typing...
      </div>
    )}
  </div>

  <div className="chat-composer">
    <input
      type="text"
      placeholder="Ask about your health or a document..."
      value={chatInput}
      onChange={(e) => setChatInput(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === "Enter" && !chatLoading) {
          sendChatMessage()
        }
      }}
    />

    <button
      className="chat-send"
      onClick={() => sendChatMessage()}
      disabled={chatLoading || !chatInput.trim()}
    >
      ↑
    </button>
  </div>

  <p className="chat-disclaimer">
    AI guidance only — always confirm medical advice with your doctor.
  </p>
</div>

  <h2>💬 MediCare AI Health Assistant</h2>
  <p>Ask your health-related questions in your preferred language.</p>
  <div className="language-selector">
  <label>🌐 Chat Language: </label>
  <select
    value={chatLanguage || patient?.preferred_language || 'English'}
    onChange={(e) => setChatLanguage(e.target.value)}
  >
    <option value="English">English</option>
    <option value="Tamil">தமிழ் (Tamil)</option>
    <option value="Hindi">हिन्दी (Hindi)</option>
    <option value="Telugu">తెలుగు (Telugu)</option>
    <option value="Kannada">ಕನ್ನಡ (Kannada)</option>
    <option value="Malayalam">മലയാളം (Malayalam)</option>
  </select>
</div>
  <div className="chat-window">
  {messages.map((msg, index) => (
    <div
      key={index}
      className={
        msg.role === "user" ? "user-message" : "bot-message"
      }
    >
      {msg.text}
    </div>
  ))}

  {chatLoading && (
    <div className="bot-message">
      MediCareAI is typing...
    </div>
  )}
</div>

<div className="chat-controls">
  <input
    type="text"
    placeholder="Ask about your health..."
    value={chatInput}
    onChange={(e) => setChatInput(e.target.value)}
    onKeyDown={(e) => {
      if (e.key === "Enter") {
        sendChatMessage();
      }
    }}
  />

  <button
    className="button"
    onClick={() => sendChatMessage()}
    disabled={chatLoading}
  >
    Send
    </button>
 </div>
</section>
</div>
)
}
return (
    <div className="app">
      <nav className="navbar">
        <a className="brand" href="#home">
          <span className="brand-icon">✚</span>
          MediCareAI
        </a>

        <div className="nav-links">
          <a href="#home">Home</a>
          <a href="#services">Services</a>
          <a href="#about">About Us</a>
        </div>

        <a className="nav-login" href="#account">Patient Login ↗</a>
      </nav>

      <main>
        <section className="hero" id="home">
          <div className="hero-content">
            <span className="eyebrow">✦ HEALTHCARE FOR EVERYONE</span>
            <h1>
              Better health.
              <br />
              <span>Closer to home.</span>
            </h1>
            <p className="hero-description">
              Access healthcare information, connect with care services,
              and explore multilingual health assistance—all in one place.
            </p>

            <div className="hero-actions">
              <a className="button button-primary" href="#account">
                Get Started <span>→</span>
              </a>
              <a className="button button-secondary" href="#services">
                Explore Services
              </a>
            </div>

            <div className="trust-note">
              <span className="trust-icon">✓</span>
              Simple, accessible and multilingual healthcare support
            </div>
          </div>

          <div className="hero-visual">
            <div className="visual-glow"></div>
            <div className="medical-card">
              <div className="medical-top">
                <div>
                  <span className="small-label">YOUR HEALTH MATTERS</span>
                  <h3>Care that understands you.</h3>
                </div>
                <span className="heart-icon">♡</span>
              </div>

              <div className="medical-illustration">
                <div className="circle circle-one"></div>
                <div className="circle circle-two"></div>
                <div className="doctor">
                  <div className="doctor-hair"></div>
                  <div className="doctor-face"></div>
                  <div className="doctor-neck"></div>
                  <div className="doctor-coat">
                    <span>✚</span>
                  </div>
                </div>
                <div className="floating-plus">✚</div>
                <div className="floating-heart">♡</div>
              </div>

              <div className="care-caption">
                <span className="status-dot"></span>
                Healthcare support made accessible
              </div>
            </div>

            <div className="float-card language-float">
              <span className="float-icon">文</span>
              <div>
                <strong>Your language</strong>
                <p>Care without barriers</p>
              </div>
            </div>

            <div className="float-card care-float">
              <span className="float-icon green">✓</span>
              <div>
                <strong>Patient first</strong>
                <p>Support for every community</p>
              </div>
            </div>
          </div>
        </section>

        <section className="stats">
          <div><strong>01</strong><span>Accessible information</span></div>
          <div><strong>02</strong><span>Multilingual support</span></div>
          <div><strong>03</strong><span>Patient-focused care</span></div>
        </section>

        <section className="services" id="services">
          <div className="section-heading">
            <span className="eyebrow">HOW WE HELP</span>
            <h2>Healthcare, made simpler.</h2>
            <p>Explore the tools designed to make your healthcare journey easier.</p>
          </div>

          <div className="service-grid">
            <article className="service-card">
              <div className="service-icon blue">♡</div>
              <h3>Health Assistance</h3>
              <p>Explore helpful health information and learn when to seek professional care.</p>
              <a href="#account">Explore assistance →</a>
            </article>

            <article className="service-card">
              <div className="service-icon purple">文</div>
              <h3>Language Support</h3>
              <p>Choose a preferred language for a more comfortable experience.</p>
              <a href="#language">Choose language →</a>
            </article>

            <article className="service-card">
              <div className="service-icon green">＋</div>
              <h3>Patient Account</h3>
              <p>Create an account to access your personalized patient experience.</p>
              <a href="#account">Get started →</a>
            </article>
          </div>
        </section>

        <section className="language-section" id="language">
          <div>
            <span className="eyebrow">CARE IN YOUR LANGUAGE</span>
            <h2>Feel understood.<br />Choose your language.</h2>
            <p>Select your preferred language for the website experience.</p>
          </div>
          <div className="language-picker">
            <label htmlFor="language">Preferred language</label>
            <select
              id="language"
              value={language}
              onChange={(event) => setLanguage(event.target.value)}
            >
              <option>English</option>
              <option>Tamil</option>
              <option>Hindi</option>
              <option>Telugu</option>
              <option>Kannada</option>
              <option>Malayalam</option>
            </select>
            <p>Selected language: <strong>{language}</strong></p>
          </div>
        </section>

        <section className="account-section" id="account">
          <span className="eyebrow">YOUR HEALTH JOURNEY STARTS HERE</span>
          <h2>Take the first step toward better access to care.</h2>
          <p>Patient registration and secure login will be connected to the backend next.</p>
          <div className="hero-actions centered">
            <button
  className="button button-primary"
  onClick={() => {
    setFormType('register')
    setMessage('')
    document.getElementById('account-form')?.scrollIntoView({ behavior: 'smooth' })
  }}
>
  Patient Sign Up →
</button>
            <button
  className="button button-secondary"
  onClick={() => {
    setFormType('login')
    setMessage('')
    document.getElementById('account-form')?.scrollIntoView({ behavior: 'smooth' })
  }}
>
              Patient Login
            </button>
          </div>
        </section>
        
<section id="account-form" className="account-section">
  <h2>
    {formType === 'register' ? 'Patient Registration' : 'Patient Login'}
  </h2>

  <p>
    {formType === 'register'
      ? 'Create your MediCareAI patient account.'
      : 'Welcome back! Login to your account.'}
  </p>

  <form onSubmit={handleSubmit}>
    {formType === 'register' && (
      <>
        <input name="first_name" placeholder="First Name" value={formData.first_name} onChange={handleChange} required />

        <input name="last_name" placeholder="Last Name" value={formData.last_name} onChange={handleChange} required />

        <select name="gender" value={formData.gender} onChange={handleChange}>
          <option value="Female">Female</option>
          <option value="Male">Male</option>
          <option value="Other">Other</option>
        </select>

        <input name="medical_condition" placeholder="Medical Condition" value={formData.medical_condition} onChange={handleChange} />

        <select name="preferred_language" value={formData.preferred_language} onChange={handleChange}>
          <option>English</option>
          <option>Tamil</option>
          <option>Hindi</option>
          <option>Malayalam</option>
          <option>Kannada</option>
          <option>Telugu</option>
        </select>
      </>
    )}

    <input type="email" name="email" placeholder="Email Address" value={formData.email} onChange={handleChange} required />

   
<input
  type="password"
  name="password"
  placeholder="Password"
  value={formData.password}
  onChange={handleChange}
  required
/>

<div className="password-rules">
  <p>Password must contain:</p>

  <div className={formData.password.length >= 8 ? "rule valid" : "rule"}>
    {formData.password.length >= 8 ? "✓" : "○"} At least 8 characters
  </div>

  <div className={/[A-Z]/.test(formData.password) ? "rule valid" : "rule"}>
    {/[A-Z]/.test(formData.password) ? "✓" : "○"} One uppercase letter
  </div>

  <div className={/[0-9]/.test(formData.password) ? "rule valid" : "rule"}>
    {/[0-9]/.test(formData.password) ? "✓" : "○"} One number
  </div>

  <div className={/[^A-Za-z0-9]/.test(formData.password) ? "rule valid" : "rule"}>
    {/[^A-Za-z0-9]/.test(formData.password) ? "✓" : "○"} One special character
  </div>
</div>


    <button type="submit" className="button button-primary">
      {formType === 'register' ? 'Create Account' : 'Login'}
    </button>
  </form>

  {message && <p>{message}</p>}
</section>

      </main>

      <footer id="about">
        <a className="brand" href="#home"><span className="brand-icon">✚</span>MediCareAI</a>
        <p>AI-powered healthcare assistance for rural communities.</p>
        <span>© 2026 MediCareAI · A healthcare assistance project</span>
      </footer>
    </div>
  )
}

export default App
