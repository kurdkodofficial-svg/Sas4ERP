import React from 'react';
import { motion } from 'motion/react';
import { Server, Database, KeyRound, Rocket, TerminalSquare } from 'lucide-react';

const CodeBlock: React.FC<{ code: string; id: string }> = ({ code, id }) => {
  const [copied, setCopied] = React.useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = code;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };
  return (
    <div className="relative group">
      <pre className="overflow-x-auto rounded-xl bg-slate-950 p-4 pr-12 text-[11.5px] leading-relaxed font-mono text-slate-300 border border-slate-800">
        <code id={id}>{code}</code>
      </pre>
      <button
        type="button"
        onClick={copy}
        className={`absolute top-2.5 right-2.5 rounded-lg px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wide transition-colors cursor-pointer ${
          copied ? 'bg-emerald-600 text-white' : 'bg-slate-800 text-slate-400 hover:text-white hover:bg-slate-700'
        }`}
      >
        {copied ? 'Copied' : 'Copy'}
      </button>
    </div>
  );
};

const Step: React.FC<{
  index: number;
  icon: React.ReactNode;
  title: string;
  children: React.ReactNode;
}> = ({ index, icon, title, children }) => (
  <motion.div
    initial={{ opacity: 0, y: 8 }}
    whileInView={{ opacity: 1, y: 0 }}
    viewport={{ once: true, margin: '-40px' }}
    className="relative pl-12 pb-8 last:pb-0"
  >
    <div className="absolute left-0 top-0 flex h-9 w-9 items-center justify-center rounded-xl bg-blue-600/10 text-blue-600 dark:text-blue-400 ring-1 ring-blue-600/20">
      {icon}
    </div>
    <div className="absolute left-[17px] top-11 bottom-0 w-px bg-slate-200 dark:bg-slate-800 last:hidden" aria-hidden />
    <p className="text-[10px] font-bold uppercase tracking-[0.15em] text-slate-400 dark:text-slate-500">
      Step {index}
    </p>
    <h3 className="mt-0.5 text-sm font-bold text-slate-900 dark:text-white">{title}</h3>
    <div className="mt-2.5 space-y-3 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
      {children}
    </div>
  </motion.div>
);

export const DeploymentGuide: React.FC<{ theme: 'light' | 'dark' }> = ({ theme }) => {
  const surface = theme === 'dark' ? 'bg-slate-900/70 border-slate-700/60' : 'bg-white border-slate-200';

  return (
    <div className={`rounded-3xl border p-6 sm:p-10 ${surface}`}>
      <div className="max-w-2xl">
        <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-blue-600 dark:text-blue-400">
          For IT Administrators
        </p>
        <h2 className="mt-1.5 text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
          Quick Deployment Guide
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
          Self-host the ERP on your own infrastructure with your own independent database.
          Follow the four steps below after downloading the release package.
        </p>
      </div>

      <div className="mt-10">
        <Step index={1} icon={<Server className="h-4 w-4" />} title="Unpack and install requirements">
          <p>
            Extract the release package on a server with Node.js 20+ (or Docker). Then install
            the dependencies from the project folder:
          </p>
          <CodeBlock
            id="code-install"
            code={`unzip sas4erp-release.zip && cd sas4erp
npm install`}
          />
        </Step>

        <Step index={2} icon={<Database className="h-4 w-4" />} title="Connect your own database">
          <p>
            The ERP is fully self-hosted: your data never leaves your infrastructure. Create a
            PostgreSQL database on your own server, then point the app to it in the{' '}
            <code className="px-1.5 py-0.5 rounded font-mono text-[11px] bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">.env</code>{' '}
            file. All tables are created automatically on first start.
          </p>
          <CodeBlock
            id="code-env"
            code={`# .env — your independent database
DATABASE_URL="postgresql://erp_user:strong-password@db.internal.lan:5432/sas4erp"
DATABASE_SSL="false"

# Optional: static hosting with a separate backend
VITE_BASE_PATH="./"
VITE_API_BASE_URL=""`}
          />
          <p>
            Use <span className="font-mono text-[11px]">DATABASE_SSL="true"</span> when your
            database connection runs over the public internet.
          </p>
        </Step>

        <Step index={3} icon={<KeyRound className="h-4 w-4" />} title="Lock down this portal (platform owner)">
          <p>
            The access codes that unlock this download portal and the release file location are
            also configured in the same{' '}
            <code className="px-1.5 py-0.5 rounded font-mono text-[11px] bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">.env</code>{' '}
            file. Keep them secret — anyone with a valid code can reach the download links.
          </p>
          <CodeBlock
            id="codes-access"
            code={`# Comma-separated list of valid client access codes
VITE_ACCESS_CODES="HOLDING-2026-ALPHA,HOLDING-2026-BRAVO"

# Where the release package is hosted (e.g. GitHub Release .zip)
VITE_LATEST_RELEASE_URL="https://github.com/your-org/sas4erp/releases/download/v1.0.0/sas4erp-v1.0.0.zip"`}
          />
        </Step>

        <Step index={4} icon={<Rocket className="h-4 w-4" />} title="Run the initial setup and start">
          <p>Start the server. On first boot it provisions the schema and prints a health check:</p>
          <CodeBlock
            id="code-start"
            code={`# Production
npm run build && npm start

# Or with Docker
docker build -t sas4erp . && docker run -p 3000:3000 --env-file .env sas4erp`}
          />
          <p>
            Open <span className="font-mono text-[11px]">http://your-server:3000</span> and sign
            in with the holding owner account created on first launch.
          </p>
        </Step>
      </div>

      <div className="mt-6 flex items-start gap-3 rounded-2xl border border-blue-200 dark:border-blue-900/60 bg-blue-50 dark:bg-blue-950/30 p-4">
        <TerminalSquare className="h-4 w-4 mt-0.5 shrink-0 text-blue-600 dark:text-blue-400" />
        <p className="text-[11px] leading-relaxed text-blue-800 dark:text-blue-300">
          Tip: run <span className="font-mono">npm run lint</span> after any configuration change
          to verify the environment parses correctly, and keep your{' '}
          <span className="font-mono">.env</span> file out of version control.
        </p>
      </div>
    </div>
  );
};
