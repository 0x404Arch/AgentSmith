package result

const SchemaVersion = "1.0"

type Envelope struct {
	SchemaVersion string `json:"schema_version"`
	Capability    string `json:"capability"`
	Status        string `json:"status"`
}

func New(capability string) Envelope {
	return Envelope{SchemaVersion: SchemaVersion, Capability: capability, Status: "ok"}
}
