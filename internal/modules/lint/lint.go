package lint

import (
	"agentsmith/internal/domain/diagnostic"
	"agentsmith/internal/domain/result"
	"strings"
)

type Summary struct {
	Errors   int `json:"errors"`
	Warnings int `json:"warnings"`
	Info     int `json:"info"`
}
type Output struct {
	result.Envelope
	Source   string                  `json:"source"`
	Findings []diagnostic.Diagnostic `json:"findings"`
	Summary  Summary                 `json:"summary"`
}

func Analyze(source, text string) Output {
	findings := []diagnostic.Diagnostic{}
	trimmed := strings.TrimSpace(text)
	if trimmed == "" {
		findings = append(findings, diagnostic.Diagnostic{Code: "PROMPT_EMPTY", Severity: diagnostic.Error, Message: "Prompt is empty.", Suggestion: "Describe the task, context, constraints, and expected output."})
	} else {
		lower := strings.ToLower(trimmed)
		for _, term := range []string{"make it better", "do the needful", "handle this", "as appropriate", "etc."} {
			if idx := strings.Index(lower, term); idx >= 0 {
				findings = append(findings, diagnostic.Diagnostic{Code: "PROMPT_VAGUE_LANGUAGE", Severity: diagnostic.Warning, Message: "Potentially vague wording: " + term, Suggestion: "Replace this phrase with a specific action and observable result.", Line: 1 + strings.Count(text[:idx], "\n")})
			}
		}
		if !containsAny(lower, "acceptance criteria", "success criteria", "expected result", "definition of done") {
			findings = append(findings, diagnostic.Diagnostic{Code: "PROMPT_MISSING_SUCCESS_CRITERIA", Severity: diagnostic.Warning, Message: "No explicit success criteria detected.", Suggestion: "Define how completion will be validated."})
		}
		if len(strings.Fields(trimmed)) < 8 {
			findings = append(findings, diagnostic.Diagnostic{Code: "PROMPT_LOW_CONTEXT", Severity: diagnostic.Info, Message: "Prompt is very short and may lack context.", Suggestion: "Add background, constraints, and expected output."})
		}
	}
	out := Output{Envelope: result.New("lint"), Source: source, Findings: findings}
	for _, f := range findings {
		switch f.Severity {
		case diagnostic.Error:
			out.Summary.Errors++
		case diagnostic.Warning:
			out.Summary.Warnings++
		case diagnostic.Info:
			out.Summary.Info++
		}
	}
	return out
}
func containsAny(s string, terms ...string) bool {
	for _, t := range terms {
		if strings.Contains(s, t) {
			return true
		}
	}
	return false
}
