package optimize

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"strings"
	"time"

	"agentsmith/internal/domain/result"
)

type Rewriter interface {
	Rewrite(context.Context, string) (string, error)
}
type Output struct {
	result.Envelope
	Model     string `json:"model"`
	Original  string `json:"original"`
	Optimized string `json:"optimized"`
	Provider  string `json:"provider"`
}
type Service struct {
	Rewriter        Rewriter
	Provider, Model string
}

func (s Service) Run(ctx context.Context, source string) (Output, error) {
	if s.Rewriter == nil {
		return Output{}, fmt.Errorf("optimizer provider is not configured")
	}
	optimized, err := s.Rewriter.Rewrite(ctx, source)
	if err != nil {
		return Output{}, err
	}
	if strings.TrimSpace(optimized) == "" {
		return Output{}, fmt.Errorf("provider returned an empty optimized prompt")
	}
	return Output{Envelope: result.New("optimize"), Provider: s.Provider, Model: s.Model, Original: source, Optimized: optimized}, nil
}

type OpenAICompatible struct {
	Endpoint, APIKey, Model string
	Client                  *http.Client
}

func (p *OpenAICompatible) Rewrite(ctx context.Context, prompt string) (string, error) {
	if p.Endpoint == "" {
		p.Endpoint = "https://api.openai.com/v1"
	}
	if p.Model == "" {
		p.Model = "gpt-4o-mini"
	}
	client := p.Client
	if client == nil {
		client = &http.Client{Timeout: 45 * time.Second}
	}
	body := map[string]any{"model": p.Model, "temperature": 0.2, "messages": []map[string]string{
		{"role": "system", "content": "Rewrite the user's prompt to be clearer, more specific, and easier for an AI coding agent to execute. Preserve intent, constraints, and requirements. Do not invent requirements. Return only the rewritten prompt."},
		{"role": "user", "content": prompt},
	}}
	encoded, _ := json.Marshal(body)
	url := strings.TrimRight(p.Endpoint, "/") + "/chat/completions"
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, url, bytes.NewReader(encoded))
	if err != nil {
		return "", err
	}
	req.Header.Set("Content-Type", "application/json")
	if p.APIKey != "" {
		req.Header.Set("Authorization", "Bearer "+p.APIKey)
	}
	resp, err := client.Do(req)
	if err != nil {
		return "", fmt.Errorf("call optimization provider: %w", err)
	}
	defer resp.Body.Close()
	data, err := io.ReadAll(io.LimitReader(resp.Body, 2<<20))
	if err != nil {
		return "", err
	}
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return "", fmt.Errorf("optimization provider returned HTTP %d: %s", resp.StatusCode, truncate(string(data), 500))
	}
	var parsed struct {
		Choices []struct {
			Message struct {
				Content string `json:"content"`
			} `json:"message"`
		} `json:"choices"`
	}
	if err = json.Unmarshal(data, &parsed); err != nil {
		return "", fmt.Errorf("decode provider response: %w", err)
	}
	if len(parsed.Choices) == 0 {
		return "", fmt.Errorf("provider response contained no choices")
	}
	return strings.TrimSpace(parsed.Choices[0].Message.Content), nil
}
func truncate(s string, n int) string {
	if len(s) > n {
		return s[:n] + "..."
	}
	return s
}
