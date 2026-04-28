import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Sparkles, Github, ShieldCheck } from 'lucide-react';
import Hero from './components/Hero.jsx';
import UploadStep from './components/UploadStep.jsx';
import ConfigureStep from './components/ConfigureStep.jsx';
import AuditDashboard from './components/AuditDashboard.jsx';
import { health } from './api.js';

export default function App() {
  const [step, setStep] = useState('hero'); // hero | upload | configure | audit
  const [preview, setPreview] = useState(null);
  const [auditConfig, setAuditConfig] = useState(null);
  const [audit, setAudit] = useState(null);
  const [serverInfo, setServerInfo] = useState(null);

  useEffect(() => {
    health().then(setServerInfo).catch(() => setServerInfo({ status: 'unreachable' }));
  }, []);

  function reset() {
    setPreview(null);
    setAuditConfig(null);
    setAudit(null);
    setStep('hero');
  }

  return (
    <div className="min-h-full">
      <Header serverInfo={serverInfo} onLogoClick={reset} />

      <main className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 pb-24">
        <AnimatePresence mode="wait">
          {step === 'hero' && (
            <motion.div
              key="hero"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              transition={{ duration: 0.4 }}
            >
              <Hero onStart={() => setStep('upload')} serverInfo={serverInfo} />
            </motion.div>
          )}

          {step === 'upload' && (
            <motion.div
              key="upload"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              transition={{ duration: 0.3 }}
            >
              <UploadStep
                onBack={() => setStep('hero')}
                onUploaded={(p) => {
                  setPreview(p);
                  setStep('configure');
                }}
              />
            </motion.div>
          )}

          {step === 'configure' && preview && (
            <motion.div
              key="configure"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              transition={{ duration: 0.3 }}
            >
              <ConfigureStep
                preview={preview}
                onBack={() => setStep('upload')}
                onAudited={(cfg, result) => {
                  setAuditConfig(cfg);
                  setAudit(result);
                  setStep('audit');
                }}
              />
            </motion.div>
          )}

          {step === 'audit' && audit && (
            <motion.div
              key="audit"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              transition={{ duration: 0.3 }}
            >
              <AuditDashboard
                audit={audit}
                config={auditConfig}
                preview={preview}
                onAuditUpdated={setAudit}
                onReset={reset}
              />
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      <Footer />
    </div>
  );
}

function Header({ serverInfo, onLogoClick }) {
  return (
    <header className="sticky top-0 z-30 border-b border-white/5 bg-ink-950/70 backdrop-blur-xl">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
        <button onClick={onLogoClick} className="flex items-center gap-2.5 group">
          <div className="relative h-8 w-8 rounded-lg bg-gradient-to-br from-accent-violet to-accent-cyan grid place-items-center shadow-glow">
            <ShieldCheck className="text-white" size={18} />
          </div>
          <div className="text-left">
            <div className="heading text-lg leading-none font-bold tracking-tight">FAIRLENS</div>
            <div className="text-[10px] text-slate-400 font-medium tracking-widest uppercase">
              Unbiased AI Decisions
            </div>
          </div>
        </button>
        <div className="flex items-center gap-2">
          <span className="hidden sm:inline-flex chip border-white/10 bg-white/5 text-slate-300">
            <Sparkles size={12} className="text-accent-violet" />
            {serverInfo?.gemini_configured ? `Gemini · ${serverInfo.model}` : 'Gemini · offline (fallback)'}
          </span>
          <a
            href="https://cloud.google.com/run"
            target="_blank"
            rel="noreferrer"
            className="chip border-white/10 bg-white/5 text-slate-300 hover:bg-white/10"
          >
            <Github size={12} /> Cloud Run-ready
          </a>
        </div>
      </div>
    </header>
  );
}

function Footer() {
  return (
    <footer className="border-t border-white/5 py-8 text-center text-xs text-slate-500">
      Built for GDG Solution Challenge · PS4 Unbiased AI Decision · Powered by Fairlearn + Gemini on Google Cloud
    </footer>
  );
}
