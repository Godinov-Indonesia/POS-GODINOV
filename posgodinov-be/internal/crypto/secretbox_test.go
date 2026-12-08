package crypto

import (
	"bytes"
	"encoding/base64"
	"encoding/hex"
	"strings"
	"testing"
)

func TestParseKey32Formats(t *testing.T) {
	raw32 := []byte("0123456789abcdef0123456789abcdef")

	hexKey, err := ParseKey32(hex.EncodeToString(raw32))
	if err != nil || !bytes.Equal(hexKey, raw32) {
		t.Fatalf("hex parse failed: err=%v", err)
	}

	b64Key, err := ParseKey32(base64.StdEncoding.EncodeToString(raw32))
	if err != nil || !bytes.Equal(b64Key, raw32) {
		t.Fatalf("base64 parse failed: err=%v", err)
	}

	rawParsed, err := ParseKey32(string(raw32))
	if err != nil || !bytes.Equal(rawParsed, raw32) {
		t.Fatalf("raw 32-byte parse failed: err=%v", err)
	}

	if _, err := ParseKey32("too-short"); err == nil {
		t.Fatal("expected error for short key")
	}
}

func TestSecretBoxEncryptDecrypt(t *testing.T) {
	box, usedDev, err := NewSecretBoxFromEnv("", "local")
	if err != nil || !usedDev {
		t.Fatalf("expected dev fallback in local env, usedDev=%v err=%v", usedDev, err)
	}

	if _, _, err := NewSecretBoxFromEnv("", "production"); err == nil {
		t.Fatal("expected error when key empty in production")
	}

	plain := `{"secret_key":"xnd_development_abc123","webhook_token":"whsec_xyz"}`
	enc, err := box.Encrypt(plain)
	if err != nil {
		t.Fatalf("encrypt failed: %v", err)
	}
	if !strings.HasPrefix(enc, "v1:") {
		t.Fatalf("expected v1: prefix, got %q", enc)
	}

	dec, err := box.Decrypt(enc)
	if err != nil {
		t.Fatalf("decrypt failed: %v", err)
	}
	if dec != plain {
		t.Fatalf("mismatch: got %q want %q", dec, plain)
	}

	if _, err := box.Decrypt("v2:invalid"); err == nil {
		t.Fatal("expected error for unknown version prefix")
	}
}

func TestMaskSecret(t *testing.T) {
	if got := MaskSecret("xnd_development_1234567890abcd"); got != "xnd_deve...abcd" {
		t.Fatalf("unexpected mask: %q", got)
	}
	if got := MaskSecret("Mid-server-abcdef1234"); got != "Mid-serv...1234" {
		t.Fatalf("unexpected mask: %q", got)
	}
	if got := MaskSecret("short123"); got != "****23" {
		t.Fatalf("unexpected short mask: %q", got)
	}
	if got := MaskSecret("abc"); got != "****" {
		t.Fatalf("unexpected tiny mask: %q", got)
	}
}
