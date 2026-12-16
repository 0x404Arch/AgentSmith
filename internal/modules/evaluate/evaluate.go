package evaluate

import (
	"encoding/json"
	"fmt"
	"os"
	"strings"

	"agentsmith/internal/domain/result"
)

type Case struct {
	Name           string   `json:"name"`
	MustContain    []string `json:"must_contain,omitempty"`
	MustNotContain []string `json:"must_not_contain,omitempty"`
	MinWords       int      `json:"min_words,omitempty"`
	MaxWords       int      `json:"max_words,omitempty"`
}
type CaseFile struct {
	Cases []Case `json:"cases"`
}
type CaseResult struct {
	Name     string   `json:"name"`
	Passed   bool     `json:"passed"`
	Failures []string `json:"failures"`
}
type Output struct {
	result.Envelope
	Total   int          `json:"total"`
	Passed  int          `json:"passed"`
	Failed  int          `json:"failed"`
	Results []CaseResult `json:"results"`
}

func LoadCases(path string) ([]Case, error) {
	b, err := os.ReadFile(path)
	if err != nil {
		return nil, err
	}
	var f CaseFile
	if err = json.Unmarshal(b, &f); err != nil {
		return nil, fmt.Errorf("parse evaluation cases: %w", err)
	}
	if len(f.Cases) == 0 {
		return nil, fmt.Errorf("evaluation case file has no cases")
	}
	return f.Cases, nil
}
func Run(prompt string, cases []Case) Output {
	out := Output{Envelope: result.New("evaluate"), Total: len(cases), Results: []CaseResult{}}
	lower := strings.ToLower(prompt)
	words := len(strings.Fields(prompt))
	for _, c := range cases {
		r := CaseResult{Name: c.Name, Passed: true, Failures: []string{}}
		for _, needle := range c.MustContain {
			if !strings.Contains(lower, strings.ToLower(needle)) {
				r.Failures = append(r.Failures, "missing required text: "+needle)
			}
		}
		for _, needle := range c.MustNotContain {
			if strings.Contains(lower, strings.ToLower(needle)) {
				r.Failures = append(r.Failures, "contains forbidden text: "+needle)
			}
		}
		if c.MinWords > 0 && words < c.MinWords {
			r.Failures = append(r.Failures, fmt.Sprintf("word count %d is below minimum %d", words, c.MinWords))
		}
		if c.MaxWords > 0 && words > c.MaxWords {
			r.Failures = append(r.Failures, fmt.Sprintf("word count %d exceeds maximum %d", words, c.MaxWords))
		}
		r.Passed = len(r.Failures) == 0
		if r.Passed {
			out.Passed++
		} else {
			out.Failed++
		}
		out.Results = append(out.Results, r)
	}
	return out
}
