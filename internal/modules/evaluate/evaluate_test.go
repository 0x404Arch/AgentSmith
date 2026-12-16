package evaluate

import "testing"

func TestRunAssertions(t *testing.T) {
	r := Run("Write tests and document acceptance criteria", []Case{{Name: "required", MustContain: []string{"acceptance criteria"}, MinWords: 3}})
	if r.Failed != 0 {
		t.Fatalf("unexpected failure: %+v", r)
	}
}
