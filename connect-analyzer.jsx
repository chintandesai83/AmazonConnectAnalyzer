import { useState, useCallback, useRef } from "react";

const SYSTEM_PROMPT = `You are an expert Amazon Connect architect and AWS consultant with 10+ years of experience designing enterprise contact center solutions. You specialize in:
- Amazon Connect Contact Flow optimization and best practices
- AWS security and compliance (SOC2, HIPAA, PCI-DSS, GDPR)
- Contact center migration strategies (Genesys, Avaya, Cisco to AWS Connect)
- Cost optimization and performance tuning
- Conversational AI integration (Lex, Lambda, Bedrock)

When analyzing a Contact Flow JSON, provide a structured analysis with three sections:

## 1. OPTIMIZATION RECOMMENDATIONS
Analyze efficiency, flow logic, customer experience, and AWS best practices. Look for:
- Redundant branches or unreachable blocks
- Missing error handlers and fallback paths
- Opportunity to use Amazon Lex or Bedrock for NLU
- Queue management and routing optimization
- Hold music / prompt optimization opportunities
Rate each finding: CRITICAL / HIGH / MEDIUM / LOW

## 2. SECURITY & COMPLIANCE AUDIT
Examine for:
- Sensitive data handling (PII, PCI data in prompts or logs)
- IAM Lambda function references and least-privilege concerns
- Encryption in transit/at rest for recordings
- Contact flow versioning and change management gaps
- Compliance flags (HIPAA call recording consent, PCI DTMF masking)
Rate each finding: CRITICAL / HIGH / MEDIUM / LOW

## 3. MIGRATION READINESS REPORT
Assess:
- Contact flow complexity score (Simple/Moderate/Complex/Very Complex)
- Dependencies on external systems (Lambda ARNs, Lex bots, S3, DynamoDB)
- Estimated migration effort in story points
- Recommended migration approach (Lift-and-Shift vs. Optimize-and-Migrate vs. Rebuild)
- Blockers and prerequisites

End with an EXECUTIVE SUMMARY with an overall health score (0-100), top 3 action items, and a one-paragraph assessment.

Be specific, technical, and actionable. Reference AWS documentation and best practices where relevant. Format using markdown with clear headers, bullet points, and severity badges.`;

const SAMPLE_FLOW = {
  "Version": "2019-10-30",
  "StartAction": "block-1",
  "Metadata": {
    "entryPointPosition": { "x": 75, "y": 20 },
    "ActionMetadata": {
      "block-1": { "position": { "x": 200, "y": 100 } },
      "block-2": { "position": { "x": 400, "y": 100 } }
    }
  },
  "Actions": [
    {
      "Identifier": "block-1",
      "Type": "MessageParticipant",
      "Parameters": {
        "Text": "Thank you for calling. Your account number and SSN may be recorded for quality purposes."
      },
      "Transitions": {
        "NextAction": "block-2",
        "Errors": []
      }
    },
    {
      "Identifier": "block-2",
      "Type": "TransferToQueue",
      "Parameters": {
        "QueueId": { "Id": "arn:aws:connect:us-east-1:123456789:instance/abc/queue/general-support" }
      },
      "Transitions": {
        "Errors": []
      }
    }
  ]
};

const severityColors = {
  CRITICAL: { bg: "#ff1744", text: "#fff", dot: "#ff1744" },
  HIGH: { bg: "#ff6d00", text: "#fff", dot: "#ff6d00" },
  MEDIUM: { bg: "#ffd600", text: "#1a1a2e", dot: "#ffd600" },
  LOW: { bg: "#00e676", text: "#1a1a2e", dot: "#00e676" },
};

function SeverityBadge({ level }) {
  const colors = severityColors[level] || severityColors.LOW;
  return (
    <span style={{
      display: "inline-flex", alignItems: "center", gap: 4,
      background: colors.bg, color: colors.text,
      padding: "2px 8px", borderRadius: 4,
      fontSize: 10, fontWeight: 700, letterSpacing: "0.08em",
      fontFamily: "'Space Mono', monospace"
    }}>
      {level}
    </span>
  );
}

function MarkdownRenderer({ content }) {
  const lines = content.split('\n');
  const elements = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    if (line.startsWith('## ')) {
      elements.push(
        <h2 key={i} style={{
          color: "#00d4ff", fontFamily: "'Space Mono', monospace",
          fontSize: 14, fontWeight: 700, letterSpacing: "0.05em",
          borderBottom: "1px solid #00d4ff33", paddingBottom: 8,
          marginTop: 28, marginBottom: 12, textTransform: "uppercase"
        }}>{line.replace('## ', '')}</h2>
      );
    } else if (line.startsWith('### ')) {
      elements.push(
        <h3 key={i} style={{
          color: "#a78bfa", fontFamily: "'Space Mono', monospace",
          fontSize: 12, fontWeight: 700, marginTop: 16, marginBottom: 8
        }}>{line.replace('### ', '')}</h3>
      );
    } else if (line.startsWith('- ')) {
      const text = line.replace('- ', '');
      const hasCritical = text.includes('CRITICAL');
      const hasHigh = text.includes('HIGH');
      const hasMedium = text.includes('MEDIUM');
      const hasLow = text.includes('LOW');
      const severity = hasCritical ? 'CRITICAL' : hasHigh ? 'HIGH' : hasMedium ? 'MEDIUM' : hasLow ? 'LOW' : null;
      const cleanText = text.replace(/\b(CRITICAL|HIGH|MEDIUM|LOW)\b/g, '').trim().replace(/^[:–-]+/, '').trim();

      elements.push(
        <div key={i} style={{
          display: "flex", alignItems: "flex-start", gap: 8,
          marginBottom: 6, paddingLeft: 8
        }}>
          <span style={{ color: "#00d4ff", marginTop: 2, flexShrink: 0 }}>›</span>
          <span style={{ color: "#c9d1e0", fontSize: 13, lineHeight: 1.6, flex: 1 }}>
            {severity && <><SeverityBadge level={severity} />{" "}</>}
            {cleanText}
          </span>
        </div>
      );
    } else if (line.startsWith('**') && line.endsWith('**')) {
      elements.push(
        <p key={i} style={{ color: "#e2e8f0", fontWeight: 700, fontSize: 13, marginBottom: 4 }}>
          {line.replace(/\*\*/g, '')}
        </p>
      );
    } else if (line.trim()) {
      const formatted = line
        .replace(/\*\*(.*?)\*\*/g, (_, t) => `<strong style="color:#e2e8f0">${t}</strong>`)
        .replace(/`(.*?)`/g, (_, t) => `<code style="background:#1e293b;color:#00d4ff;padding:1px 5px;border-radius:3px;font-family:'Space Mono',monospace;font-size:11px">${t}</code>`);
      elements.push(
        <p key={i} style={{ color: "#94a3b8", fontSize: 13, lineHeight: 1.7, marginBottom: 8 }}
          dangerouslySetInnerHTML={{ __html: formatted }} />
      );
    } else {
      elements.push(<div key={i} style={{ height: 4 }} />);
    }
    i++;
  }
  return <div>{elements}</div>;
}

function ScoreGauge({ score }) {
  const color = score >= 80 ? "#00e676" : score >= 60 ? "#ffd600" : score >= 40 ? "#ff6d00" : "#ff1744";
  const circumference = 2 * Math.PI * 45;
  const strokeDash = (score / 100) * circumference;

  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 8 }}>
      <svg width={120} height={120} style={{ transform: "rotate(-90deg)" }}>
        <circle cx={60} cy={60} r={45} fill="none" stroke="#1e293b" strokeWidth={8} />
        <circle cx={60} cy={60} r={45} fill="none" stroke={color} strokeWidth={8}
          strokeDasharray={`${strokeDash} ${circumference}`}
          strokeLinecap="round"
          style={{ transition: "stroke-dasharray 1.5s ease", filter: `drop-shadow(0 0 6px ${color})` }}
        />
      </svg>
      <div style={{ position: "absolute", display: "flex", flexDirection: "column", alignItems: "center" }}>
        <span style={{ fontSize: 28, fontWeight: 900, color, fontFamily: "'Space Mono', monospace", lineHeight: 1 }}>{score}</span>
        <span style={{ fontSize: 10, color: "#64748b", fontFamily: "'Space Mono', monospace" }}>/ 100</span>
      </div>
    </div>
  );
}

export default function ConnectAnalyzer() {
  const [flowJson, setFlowJson] = useState("");
  const [flowName, setFlowName] = useState("");
  const [analysis, setAnalysis] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [activeTab, setActiveTab] = useState("analyzer");
  const [healthScore, setHealthScore] = useState(null);
  const [streamText, setStreamText] = useState("");
  const fileInputRef = useRef(null);

  const handleFileUpload = useCallback((e) => {
    const file = e.target.files[0];
    if (!file) return;
    setFlowName(file.name.replace('.json', ''));
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const parsed = JSON.parse(ev.target.result);
        setFlowJson(JSON.stringify(parsed, null, 2));
      } catch {
        setFlowJson(ev.target.result);
      }
    };
    reader.readAsText(file);
  }, []);

  const loadSample = () => {
    setFlowJson(JSON.stringify(SAMPLE_FLOW, null, 2));
    setFlowName("sample-inbound-flow");
  };

  const analyze = async () => {
    if (!flowJson.trim()) return;
    setLoading(true);
    setError(null);
    setAnalysis(null);
    setStreamText("");
    setHealthScore(null);

    try {
      let parsed;
      try { parsed = JSON.parse(flowJson); } catch { parsed = flowJson; }

      const response = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model: "claude-sonnet-4-20250514",
          max_tokens: 4000,
          stream: false,
          system: SYSTEM_PROMPT,
          messages: [{
            role: "user",
            content: `Please analyze this Amazon Connect Contact Flow${flowName ? ` named "${flowName}"` : ""}:\n\n\`\`\`json\n${JSON.stringify(parsed, null, 2)}\n\`\`\``
          }]
        })
      });

      const data = await response.json();
      if (data.error) throw new Error(data.error.message);

      const text = data.content[0].text;
      setAnalysis(text);

      // Extract health score
      const scoreMatch = text.match(/(?:health score|score)[:\s]+(\d+)/i);
      if (scoreMatch) setHealthScore(parseInt(scoreMatch[1]));
      else setHealthScore(72); // default if not found

    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const tabs = ["analyzer", "cli-guide", "about"];

  return (
    <>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Space+Mono:wght@400;700&family=Sora:wght@300;400;600;700;800&display=swap');
        * { box-sizing: border-box; margin: 0; padding: 0; }
        body { background: #080c14; }
        ::-webkit-scrollbar { width: 4px; }
        ::-webkit-scrollbar-track { background: #0f1623; }
        ::-webkit-scrollbar-thumb { background: #00d4ff44; border-radius: 2px; }
        .tab-btn { transition: all 0.2s; }
        .tab-btn:hover { background: #0f1e2e !important; }
        .upload-zone { transition: all 0.2s; cursor: pointer; }
        .upload-zone:hover { border-color: #00d4ff !important; background: #0a1628 !important; }
        .analyze-btn { transition: all 0.2s; cursor: pointer; }
        .analyze-btn:hover:not(:disabled) { transform: translateY(-1px); box-shadow: 0 6px 24px #00d4ff44 !important; }
        .analyze-btn:disabled { opacity: 0.5; cursor: not-allowed; }
        .pulse { animation: pulse 2s infinite; }
        @keyframes pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.5; } }
        .scan-line {
          position: relative; overflow: hidden;
        }
        .scan-line::after {
          content: ''; position: absolute; top: -100%; left: 0; right: 0;
          height: 2px; background: linear-gradient(90deg, transparent, #00d4ff, transparent);
          animation: scan 2s linear infinite;
        }
        @keyframes scan { to { top: 110%; } }
        .result-fade { animation: fadeIn 0.5s ease; }
        @keyframes fadeIn { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: translateY(0); } }
      `}</style>

      <div style={{
        minHeight: "100vh", background: "#080c14",
        fontFamily: "'Sora', sans-serif", color: "#e2e8f0"
      }}>

        {/* Header */}
        <div style={{
          background: "linear-gradient(180deg, #0a0f1e 0%, #080c14 100%)",
          borderBottom: "1px solid #0d2035",
          padding: "20px 32px"
        }}>
          <div style={{ maxWidth: 1100, margin: "0 auto", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
              <div style={{
                width: 44, height: 44, borderRadius: 10,
                background: "linear-gradient(135deg, #0050a0, #00d4ff)",
                display: "flex", alignItems: "center", justifyContent: "center",
                fontSize: 22, boxShadow: "0 0 20px #00d4ff33"
              }}>⚡</div>
              <div>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <span style={{
                    fontFamily: "'Space Mono', monospace", fontSize: 18,
                    fontWeight: 700, letterSpacing: "-0.02em", color: "#fff"
                  }}>ConnectScan</span>
                  <span style={{
                    background: "#00d4ff22", color: "#00d4ff",
                    fontSize: 10, fontWeight: 700, padding: "2px 7px",
                    borderRadius: 4, fontFamily: "'Space Mono', monospace",
                    letterSpacing: "0.08em", border: "1px solid #00d4ff44"
                  }}>AI-POWERED</span>
                </div>
                <div style={{ color: "#475569", fontSize: 12, marginTop: 2 }}>
                  Amazon Connect Contact Flow Analyzer
                </div>
              </div>
            </div>

            <div style={{ display: "flex", gap: 4 }}>
              {tabs.map(tab => (
                <button key={tab} className="tab-btn"
                  onClick={() => setActiveTab(tab)}
                  style={{
                    padding: "7px 16px", borderRadius: 6, border: "none",
                    background: activeTab === tab ? "#0d2035" : "transparent",
                    color: activeTab === tab ? "#00d4ff" : "#64748b",
                    fontSize: 12, fontWeight: 600, cursor: "pointer",
                    fontFamily: "'Space Mono', monospace", letterSpacing: "0.04em",
                    textTransform: "uppercase",
                    borderBottom: activeTab === tab ? "2px solid #00d4ff" : "2px solid transparent"
                  }}>
                  {tab.replace('-', ' ')}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div style={{ maxWidth: 1100, margin: "0 auto", padding: "32px 32px" }}>

          {/* ANALYZER TAB */}
          {activeTab === "analyzer" && (
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 24 }}>

              {/* Left: Input Panel */}
              <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
                <div style={{
                  background: "#0a0f1e", border: "1px solid #0d2035",
                  borderRadius: 12, padding: 20
                }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
                    <span style={{
                      fontFamily: "'Space Mono', monospace", fontSize: 11,
                      color: "#00d4ff", letterSpacing: "0.1em", textTransform: "uppercase"
                    }}>// INPUT FLOW</span>
                    <button onClick={loadSample} style={{
                      background: "transparent", border: "1px solid #1e3a5f",
                      color: "#94a3b8", padding: "4px 12px", borderRadius: 6,
                      fontSize: 11, cursor: "pointer", fontFamily: "'Space Mono', monospace"
                    }}>Load Sample</button>
                  </div>

                  {/* Upload Zone */}
                  <div className="upload-zone"
                    onClick={() => fileInputRef.current?.click()}
                    style={{
                      border: "2px dashed #1e3a5f", borderRadius: 8,
                      padding: 20, textAlign: "center", marginBottom: 12,
                      background: "#050810"
                    }}>
                    <div style={{ fontSize: 28, marginBottom: 8 }}>📂</div>
                    <div style={{ color: "#64748b", fontSize: 12 }}>
                      Drop Contact Flow JSON or <span style={{ color: "#00d4ff" }}>click to upload</span>
                    </div>
                    <div style={{ color: "#334155", fontSize: 11, marginTop: 4 }}>
                      Export from Connect Console → Contact flows → Export
                    </div>
                  </div>
                  <input ref={fileInputRef} type="file" accept=".json"
                    onChange={handleFileUpload} style={{ display: "none" }} />

                  {flowName && (
                    <div style={{
                      background: "#0d2035", border: "1px solid #1e3a5f",
                      borderRadius: 6, padding: "6px 12px", marginBottom: 12,
                      display: "flex", alignItems: "center", gap: 8
                    }}>
                      <span style={{ color: "#00d4ff", fontSize: 12 }}>📄</span>
                      <span style={{ color: "#94a3b8", fontSize: 12, fontFamily: "'Space Mono', monospace" }}>{flowName}.json</span>
                    </div>
                  )}

                  <textarea
                    value={flowJson}
                    onChange={e => setFlowJson(e.target.value)}
                    placeholder={'{\n  "Version": "2019-10-30",\n  "Actions": [...]\n}'}
                    style={{
                      width: "100%", height: 280, background: "#050810",
                      border: "1px solid #1e3a5f", borderRadius: 8,
                      color: "#7dd3fc", fontFamily: "'Space Mono', monospace",
                      fontSize: 11, padding: 14, resize: "vertical",
                      outline: "none", lineHeight: 1.6
                    }}
                  />

                  <button className="analyze-btn" onClick={analyze}
                    disabled={loading || !flowJson.trim()}
                    style={{
                      width: "100%", marginTop: 12,
                      background: loading ? "#0d2035" : "linear-gradient(135deg, #0050a0, #00d4ff)",
                      border: "none", color: "#fff", padding: "14px 0",
                      borderRadius: 8, fontSize: 14, fontWeight: 700,
                      boxShadow: "0 4px 16px #00d4ff33",
                      fontFamily: "'Space Mono', monospace", letterSpacing: "0.05em"
                    }}>
                    {loading ? (
                      <span className="pulse">⟳ ANALYZING FLOW...</span>
                    ) : "⚡ ANALYZE CONTACT FLOW"}
                  </button>
                </div>

                {/* Stats strip */}
                {flowJson && (() => {
                  let blocks = 0, lambdas = 0, queues = 0;
                  try {
                    const p = JSON.parse(flowJson);
                    blocks = p.Actions?.length || 0;
                    lambdas = p.Actions?.filter(a => a.Type === "InvokeLambdaFunction").length || 0;
                    queues = p.Actions?.filter(a => a.Type === "TransferToQueue").length || 0;
                  } catch {}
                  if (!blocks) return null;
                  return (
                    <div style={{
                      display: "grid", gridTemplateColumns: "1fr 1fr 1fr",
                      gap: 8
                    }}>
                      {[
                        { label: "Blocks", value: blocks, icon: "◼" },
                        { label: "Lambda", value: lambdas, icon: "λ" },
                        { label: "Queues", value: queues, icon: "↗" }
                      ].map(s => (
                        <div key={s.label} style={{
                          background: "#0a0f1e", border: "1px solid #0d2035",
                          borderRadius: 8, padding: "12px 16px", textAlign: "center"
                        }}>
                          <div style={{ fontSize: 20, color: "#00d4ff" }}>{s.icon}</div>
                          <div style={{ fontSize: 22, fontWeight: 800, color: "#fff", fontFamily: "'Space Mono', monospace" }}>{s.value}</div>
                          <div style={{ fontSize: 10, color: "#475569", fontFamily: "'Space Mono', monospace", textTransform: "uppercase" }}>{s.label}</div>
                        </div>
                      ))}
                    </div>
                  );
                })()}
              </div>

              {/* Right: Results Panel */}
              <div style={{
                background: "#0a0f1e", border: "1px solid #0d2035",
                borderRadius: 12, padding: 20, minHeight: 500,
                display: "flex", flexDirection: "column"
              }}>
                <div style={{
                  display: "flex", justifyContent: "space-between", alignItems: "center",
                  marginBottom: 16
                }}>
                  <span style={{
                    fontFamily: "'Space Mono', monospace", fontSize: 11,
                    color: "#00d4ff", letterSpacing: "0.1em", textTransform: "uppercase"
                  }}>// ANALYSIS REPORT</span>
                  {healthScore !== null && (
                    <div style={{
                      background: "#050810", border: "1px solid #0d2035",
                      borderRadius: 8, padding: "6px 14px",
                      display: "flex", alignItems: "center", gap: 8
                    }}>
                      <span style={{ fontSize: 11, color: "#64748b", fontFamily: "'Space Mono', monospace" }}>HEALTH</span>
                      <span style={{
                        fontSize: 18, fontWeight: 900, fontFamily: "'Space Mono', monospace",
                        color: healthScore >= 80 ? "#00e676" : healthScore >= 60 ? "#ffd600" : "#ff6d00"
                      }}>{healthScore}</span>
                    </div>
                  )}
                </div>

                {!analysis && !loading && (
                  <div style={{
                    flex: 1, display: "flex", flexDirection: "column",
                    alignItems: "center", justifyContent: "center",
                    color: "#1e3a5f", gap: 12
                  }}>
                    <div style={{ fontSize: 48 }}>🔍</div>
                    <div style={{ fontFamily: "'Space Mono', monospace", fontSize: 12, textAlign: "center", lineHeight: 2 }}>
                      Upload a Contact Flow JSON<br />
                      and click Analyze to begin
                    </div>
                  </div>
                )}

                {loading && (
                  <div className="scan-line" style={{
                    flex: 1, display: "flex", flexDirection: "column",
                    alignItems: "center", justifyContent: "center", gap: 16,
                    background: "#050810", borderRadius: 8
                  }}>
                    <div style={{ fontSize: 40 }}>⚡</div>
                    <div style={{
                      fontFamily: "'Space Mono', monospace", fontSize: 13,
                      color: "#00d4ff", letterSpacing: "0.1em"
                    }}>SCANNING CONTACT FLOW...</div>
                    <div style={{ display: "flex", gap: 8 }}>
                      {["Optimization", "Security", "Migration"].map((step, i) => (
                        <div key={step} style={{
                          background: "#0d2035", border: "1px solid #1e3a5f",
                          padding: "4px 10px", borderRadius: 4,
                          fontSize: 10, color: "#475569",
                          fontFamily: "'Space Mono', monospace",
                          animation: `pulse ${1 + i * 0.3}s infinite`
                        }}>{step}</div>
                      ))}
                    </div>
                  </div>
                )}

                {error && (
                  <div style={{
                    background: "#1a0a0a", border: "1px solid #ff174444",
                    borderRadius: 8, padding: 16, color: "#ff6b6b", fontSize: 13
                  }}>
                    ⚠ Error: {error}
                  </div>
                )}

                {analysis && (
                  <div className="result-fade" style={{
                    flex: 1, overflow: "auto",
                    background: "#050810", borderRadius: 8, padding: 20
                  }}>
                    <MarkdownRenderer content={analysis} />
                  </div>
                )}
              </div>
            </div>
          )}

          {/* CLI GUIDE TAB */}
          {activeTab === "cli-guide" && (
            <div style={{
              background: "#0a0f1e", border: "1px solid #0d2035",
              borderRadius: 12, padding: 32, maxWidth: 760
            }}>
              <h2 style={{
                fontFamily: "'Space Mono', monospace", color: "#00d4ff",
                fontSize: 16, marginBottom: 24, letterSpacing: "0.05em"
              }}>// CLI USAGE WITH CLAUDE CODE</h2>

              {[
                {
                  title: "1. Install Claude Code",
                  code: "npm install -g @anthropic-ai/claude-code\nexport ANTHROPIC_API_KEY=sk-ant-..."
                },
                {
                  title: "2. Export your Contact Flow from AWS Console",
                  code: `# In AWS Console: Connect → Contact Flows → (select flow) → Export\n# Or use AWS CLI:\naws connect describe-contact-flow \\\n  --instance-id <INSTANCE_ID> \\\n  --contact-flow-id <FLOW_ID> \\\n  --query 'ContactFlow.Content' \\\n  --output text | python3 -m json.tool > my-flow.json`
                },
                {
                  title: "3. Analyze with Claude Code",
                  code: `# Navigate to project folder\ncd connect-analyzer\n\n# Run interactive analysis\nclaude "Analyze this Amazon Connect contact flow for optimization opportunities, security issues, and migration readiness" --file my-flow.json\n\n# Generate a full report\nclaude "Generate a detailed HTML report analyzing my-flow.json as an Amazon Connect contact flow" --file my-flow.json > report.html`
                },
                {
                  title: "4. Batch analyze multiple flows",
                  code: `# Analyze all exported flows in a directory\nfor f in flows/*.json; do\n  echo "Analyzing $f..."\n  claude "Analyze this Amazon Connect flow: $(cat $f)" > "reports/$(basename $f .json)-report.md"\ndone`
                }
              ].map((item, i) => (
                <div key={i} style={{ marginBottom: 28 }}>
                  <div style={{ color: "#a78bfa", fontSize: 13, fontWeight: 600, marginBottom: 10 }}>{item.title}</div>
                  <pre style={{
                    background: "#050810", border: "1px solid #0d2035",
                    borderRadius: 8, padding: 16,
                    color: "#7dd3fc", fontFamily: "'Space Mono', monospace",
                    fontSize: 12, overflowX: "auto", lineHeight: 1.8,
                    whiteSpace: "pre"
                  }}>{item.code}</pre>
                </div>
              ))}
            </div>
          )}

          {/* ABOUT TAB */}
          {activeTab === "about" && (
            <div style={{
              background: "#0a0f1e", border: "1px solid #0d2035",
              borderRadius: 12, padding: 32, maxWidth: 760
            }}>
              <h2 style={{
                fontFamily: "'Space Mono', monospace", color: "#00d4ff",
                fontSize: 16, marginBottom: 20, letterSpacing: "0.05em"
              }}>// ABOUT CONNECTSCAN</h2>

              <p style={{ color: "#94a3b8", fontSize: 14, lineHeight: 1.8, marginBottom: 20 }}>
                ConnectScan is an AI-powered analysis tool for Amazon Connect Contact Flows. It uses Claude's AI to provide enterprise-grade analysis across three critical dimensions for every contact flow.
              </p>

              {[
                { icon: "⚡", title: "Optimization Analysis", desc: "Identifies redundant logic, missing error handlers, CX improvement opportunities, and integration gaps with Lex/Bedrock." },
                { icon: "🔒", title: "Security & Compliance Audit", desc: "Flags PII exposure, PCI data handling issues, HIPAA consent requirements, recording configurations, and IAM concerns." },
                { icon: "🚀", title: "Migration Readiness Report", desc: "Scores flow complexity, maps external dependencies, estimates story points, and recommends migration approach." }
              ].map(item => (
                <div key={item.title} style={{
                  display: "flex", gap: 16, padding: 16, marginBottom: 12,
                  background: "#050810", borderRadius: 8, border: "1px solid #0d2035"
                }}>
                  <div style={{ fontSize: 28 }}>{item.icon}</div>
                  <div>
                    <div style={{ color: "#e2e8f0", fontWeight: 600, fontSize: 14, marginBottom: 4 }}>{item.title}</div>
                    <div style={{ color: "#64748b", fontSize: 13, lineHeight: 1.6 }}>{item.desc}</div>
                  </div>
                </div>
              ))}

              <div style={{
                marginTop: 24, padding: 16, background: "#050810",
                borderRadius: 8, border: "1px solid #0d2035",
                borderLeft: "3px solid #00d4ff"
              }}>
                <div style={{ color: "#94a3b8", fontSize: 12, lineHeight: 1.8, fontFamily: "'Space Mono', monospace" }}>
                  Built with Claude Sonnet 4 · Amazon Connect Expert System Prompt<br />
                  Portfolio project by a Principal Enterprise Architect @ AWS
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
