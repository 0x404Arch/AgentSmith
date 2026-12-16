package cli

import (
	"context"
	"encoding/json"
	"flag"
	"fmt"
	"io"
	"os"
	"strings"
	"time"

	"agentsmith/internal/modules/compress"
	"agentsmith/internal/modules/evaluate"
	"agentsmith/internal/modules/lint"
	"agentsmith/internal/modules/optimize"
	"agentsmith/internal/modules/scan"
)

// Version is the CLI version reported by --version. It is overridden at build
// time with -ldflags "-X agentsmith/internal/interfaces/cli.Version=<version>".
var Version = "dev"

func Run(args []string, stdout, stderr io.Writer) int {
	if len(args) == 0 || args[0] == "--help" || args[0] == "-h" || args[0] == "help" {
		usage(stdout)
		return 0
	}
	if args[0] == "--version" || args[0] == "-v" || args[0] == "version" {
		fmt.Fprintf(stdout, "agentsmith %s\n", Version)
		return 0
	}
	if args[0] != "prompt-linter" {
		fmt.Fprintf(stderr, "unknown root command %q\n", args[0])
		usage(stderr)
		return 2
	}
	if len(args) == 1 || args[1] == "--help" || args[1] == "-h" {
		usage(stdout)
		return 0
	}
	if len(args) < 2 {
		usage(stderr)
		return 2
	}
	switch args[1] {
	case "lint":
		return runLint(args[2:], stdout, stderr)
	case "compress":
		return runCompress(args[2:], stdout, stderr)
	case "scan":
		return runScan(args[2:], stdout, stderr)
	case "evaluate":
		return runEvaluate(args[2:], stdout, stderr)
	case "optimize":
		return runOptimize(args[2:], stdout, stderr)
	default:
		fmt.Fprintf(stderr, "unknown capability %q\n", args[1])
		usage(stderr)
		return 2
	}
}
func common(name string, args []string, stderr io.Writer) (*flag.FlagSet, *bool, *string, error) {
	fs := flag.NewFlagSet(name, flag.ContinueOnError)
	fs.SetOutput(stderr)
	stdin := fs.Bool("stdin", false, "read input from stdin")
	format := fs.String("format", "text", "output format: text or json")
	args = normalizeArgs(args, map[string]bool{"format": true}, map[string]bool{"stdin": true})
	err := fs.Parse(args)
	if err != nil {
		return fs, stdin, format, err
	}
	if *format != "text" && *format != "json" {
		return fs, stdin, format, fmt.Errorf("format must be text or json")
	}
	return fs, stdin, format, nil
}
func readInput(fs *flag.FlagSet, stdin bool) (string, string, error) {
	if stdin {
		if fs.NArg() != 0 {
			return "", "", fmt.Errorf("do not pass a file with --stdin")
		}
		b, e := io.ReadAll(os.Stdin)
		return "stdin", string(b), e
	}
	if fs.NArg() != 1 {
		return "", "", fmt.Errorf("provide exactly one input file or use --stdin")
	}
	p := fs.Arg(0)
	b, e := os.ReadFile(p)
	return p, string(b), e
}
func emit(w io.Writer, format string, v any, text string) error {
	if format == "json" {
		e := json.NewEncoder(w)
		e.SetIndent("", "  ")
		return e.Encode(v)
	}
	_, err := fmt.Fprintln(w, text)
	return err
}
func runLint(args []string, out, errw io.Writer) int {
	fs, stdin, format, e := common("lint", args, errw)
	if e != nil {
		return 2
	}
	src, body, e := readInput(fs, *stdin)
	if e != nil {
		fmt.Fprintln(errw, e)
		return 2
	}
	r := lint.Analyze(src, body)
	var b strings.Builder
	fmt.Fprintf(&b, "Lint: %s | errors=%d warnings=%d info=%d", src, r.Summary.Errors, r.Summary.Warnings, r.Summary.Info)
	for _, f := range r.Findings {
		fmt.Fprintf(&b, "\n[%s] %s: %s", f.Severity, f.Code, f.Message)
		if f.Suggestion != "" {
			fmt.Fprintf(&b, "\n  Suggestion: %s", f.Suggestion)
		}
	}
	if e = emit(out, *format, r, b.String()); e != nil {
		fmt.Fprintln(errw, e)
		return 2
	}
	if r.Summary.Errors > 0 {
		return 1
	}
	return 0
}
func runCompress(args []string, out, errw io.Writer) int {
	fs, stdin, format, e := common("compress", args, errw)
	if e != nil {
		return 2
	}
	_, body, e := readInput(fs, *stdin)
	if e != nil {
		fmt.Fprintln(errw, e)
		return 2
	}
	r := compress.Run(body)
	if e = emit(out, *format, r, r.Text); e != nil {
		fmt.Fprintln(errw, e)
		return 2
	}
	return 0
}
func runScan(args []string, out, errw io.Writer) int {
	fs := flag.NewFlagSet("scan", flag.ContinueOnError)
	fs.SetOutput(errw)
	format := fs.String("format", "text", "output format: text or json")
	args = normalizeArgs(args, map[string]bool{"format": true}, map[string]bool{})
	if e := fs.Parse(args); e != nil {
		return 2
	}
	if *format != "text" && *format != "json" {
		fmt.Fprintln(errw, "format must be text or json")
		return 2
	}
	if fs.NArg() != 1 {
		fmt.Fprintln(errw, "usage: as prompt-linter scan <directory> [--format json]")
		return 2
	}
	r, e := scan.Run(fs.Arg(0))
	if e != nil {
		fmt.Fprintln(errw, e)
		return 2
	}
	text := fmt.Sprintf("Scan: %s | files=%d directories=%d\nLanguages: %s\nTechnologies: %s", r.Root, r.Files, r.Directories, strings.Join(r.Languages, ", "), strings.Join(r.Technologies, ", "))
	if e = emit(out, *format, r, text); e != nil {
		fmt.Fprintln(errw, e)
		return 2
	}
	return 0
}
func runEvaluate(args []string, out, errw io.Writer) int {
	fs := flag.NewFlagSet("evaluate", flag.ContinueOnError)
	fs.SetOutput(errw)
	stdin := fs.Bool("stdin", false, "read prompt from stdin")
	format := fs.String("format", "text", "output format: text or json")
	casesPath := fs.String("cases", "", "path to JSON evaluation cases")
	args = normalizeArgs(args, map[string]bool{"format": true, "cases": true}, map[string]bool{"stdin": true})
	if e := fs.Parse(args); e != nil {
		return 2
	}
	if *format != "text" && *format != "json" {
		fmt.Fprintln(errw, "format must be text or json")
		return 2
	}
	if *casesPath == "" {
		fmt.Fprintln(errw, "--cases is required")
		return 2
	}
	src, body, e := readInput(fs, *stdin)
	if e != nil {
		fmt.Fprintln(errw, e)
		return 2
	}
	cases, e := evaluate.LoadCases(*casesPath)
	if e != nil {
		fmt.Fprintln(errw, e)
		return 2
	}
	r := evaluate.Run(body, cases)
	var b strings.Builder
	fmt.Fprintf(&b, "Evaluation: %d/%d passed", r.Passed, r.Total)
	for _, c := range r.Results {
		if !c.Passed {
			fmt.Fprintf(&b, "\n- %s: %s", c.Name, strings.Join(c.Failures, "; "))
		}
	}
	_ = src
	if e = emit(out, *format, r, b.String()); e != nil {
		fmt.Fprintln(errw, e)
		return 2
	}
	if r.Failed > 0 {
		return 1
	}
	return 0
}
func runOptimize(args []string, out, errw io.Writer) int {
	fs := flag.NewFlagSet("optimize", flag.ContinueOnError)
	fs.SetOutput(errw)
	stdin := fs.Bool("stdin", false, "read input from stdin")
	format := fs.String("format", "text", "output format: text or json")
	endpoint := fs.String("endpoint", "https://api.openai.com/v1", "OpenAI-compatible API base URL")
	model := fs.String("model", "gpt-4o-mini", "model name")
	keyEnv := fs.String("api-key-env", "OPENAI_API_KEY", "environment variable containing provider API key")
	args = normalizeArgs(args, map[string]bool{"format": true, "endpoint": true, "model": true, "api-key-env": true}, map[string]bool{"stdin": true})
	if e := fs.Parse(args); e != nil {
		return 2
	}
	if *format != "text" && *format != "json" {
		fmt.Fprintln(errw, "format must be text or json")
		return 2
	}
	src, body, e := readInput(fs, *stdin)
	if e != nil {
		fmt.Fprintln(errw, e)
		return 2
	}
	key := os.Getenv(*keyEnv)
	if key == "" {
		fmt.Fprintf(errw, "API key environment variable %s is empty\n", *keyEnv)
		return 2
	}
	provider := &optimize.OpenAICompatible{Endpoint: *endpoint, Model: *model, APIKey: key}
	ctx, cancel := context.WithTimeout(context.Background(), 50*time.Second)
	defer cancel()
	r, e := (optimize.Service{Rewriter: provider, Provider: "openai-compatible", Model: *model}).Run(ctx, body)
	if e != nil {
		fmt.Fprintln(errw, e)
		return 2
	}
	r.Original = src + ": " + r.Original
	if e = emit(out, *format, r, r.Optimized); e != nil {
		fmt.Fprintln(errw, e)
		return 2
	}
	return 0
}

// normalizeArgs allows flags to appear before or after positional arguments.
func normalizeArgs(args []string, valueFlags, boolFlags map[string]bool) []string {
	flags, positional := []string{}, []string{}
	for i := 0; i < len(args); i++ {
		a := args[i]
		if !strings.HasPrefix(a, "-") {
			positional = append(positional, a)
			continue
		}
		name := strings.TrimLeft(a, "-")
		if eq := strings.IndexByte(name, '='); eq >= 0 {
			flags = append(flags, a)
			continue
		}
		flags = append(flags, a)
		if valueFlags[name] && i+1 < len(args) {
			i++
			flags = append(flags, args[i])
		}
		_ = boolFlags[name]
	}
	return append(flags, positional...)
}

func usage(w io.Writer) {
	fmt.Fprintln(w, "AgentSmith - agent-first developer toolkit")
	fmt.Fprintln(w, "Usage: as prompt-linter <lint|optimize|compress|scan|evaluate> [options]")
	fmt.Fprintln(w, "  lint <file>|--stdin       Deterministic prompt analysis")
	fmt.Fprintln(w, "  optimize <file>|--stdin   Rewrite using an OpenAI-compatible provider")
	fmt.Fprintln(w, "  compress <file>|--stdin   Conservative text compression")
	fmt.Fprintln(w, "  scan <directory>          Local repository inventory")
	fmt.Fprintln(w, "  evaluate <file> --cases <cases.json>  Evaluate prompt against assertions")
	fmt.Fprintf(w, "  -v, --version             Print version (%s)\n", Version)
}
