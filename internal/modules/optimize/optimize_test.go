package optimize

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestOpenAICompatibleRewrite(t *testing.T) {
	s := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"choices":[{"message":{"content":"clear rewritten prompt"}}]}`))
	}))
	defer s.Close()
	p := &OpenAICompatible{Endpoint: s.URL, Model: "test"}
	got, e := p.Rewrite(context.Background(), "rough prompt")
	if e != nil {
		t.Fatal(e)
	}
	if !strings.Contains(got, "rewritten") {
		t.Fatalf("unexpected output %q", got)
	}
}
