package crypto

import (
	"crypto/aes"
	"crypto/cipher"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"errors"
	"fmt"
	"io"
	"strings"
)

const (
	secretVersionPrefix = "v1:"
	devFallbackSeed     = "posgodinov-dev-only-payment-encryption-key-v1"
)

// SecretBox encrypts and decrypts payment gateway credentials using AES-256-GCM.
type SecretBox struct {
	aead cipher.AEAD
}

// ParseKey32 decodes a 32-byte AES-256 key from 64-char hex, base64 (std/raw/url), or raw 32 bytes.
func ParseKey32(raw string) ([]byte, error) {
	s := strings.TrimSpace(raw)
	if s == "" {
		return nil, errors.New("PAYMENT_ENCRYPTION_KEY tidak boleh kosong")
	}

	if len(s) == 64 {
		if key, err := hex.DecodeString(s); err == nil && len(key) == 32 {
			return key, nil
		}
	}

	for _, enc := range []*base64.Encoding{
		base64.StdEncoding,
		base64.RawStdEncoding,
		base64.URLEncoding,
		base64.RawURLEncoding,
	} {
		if key, err := enc.DecodeString(s); err == nil && len(key) == 32 {
			return key, nil
		}
	}

	if b := []byte(s); len(b) == 32 {
		return b, nil
	}

	return nil, errors.New("PAYMENT_ENCRYPTION_KEY harus tepat 32 byte (64 karakter hex, base64 32 byte, atau string 32 byte)")
}

// NewSecretBox constructs a SecretBox from a raw 32-byte key.
func NewSecretBox(key []byte) (*SecretBox, error) {
	if len(key) != 32 {
		return nil, fmt.Errorf("kunci AES-256 harus tepat 32 byte, diterima %d byte", len(key))
	}
	block, err := aes.NewCipher(key)
	if err != nil {
		return nil, fmt.Errorf("gagal inisialisasi cipher AES: %w", err)
	}
	aead, err := cipher.NewGCM(block)
	if err != nil {
		return nil, fmt.Errorf("gagal inisialisasi AES-GCM: %w", err)
	}
	return &SecretBox{aead: aead}, nil
}

// NewSecretBoxFromEnv builds a SecretBox from env config.
// In non-production environments, an empty rawKey falls back to a deterministic dev-only key and returns usedDevFallback=true.
func NewSecretBoxFromEnv(rawKey, appEnv string) (*SecretBox, bool, error) {
	trimmed := strings.TrimSpace(rawKey)
	if trimmed == "" {
		if strings.EqualFold(strings.TrimSpace(appEnv), "production") {
			return nil, false, errors.New("PAYMENT_ENCRYPTION_KEY wajib diatur di production")
		}
		sum := sha256.Sum256([]byte(devFallbackSeed))
		box, err := NewSecretBox(sum[:])
		if err != nil {
			return nil, false, err
		}
		return box, true, nil
	}

	key, err := ParseKey32(trimmed)
	if err != nil {
		return nil, false, err
	}
	box, err := NewSecretBox(key)
	if err != nil {
		return nil, false, err
	}
	return box, false, nil
}

// Encrypt encrypts plaintext into "v1:" + base64(nonce || ciphertext).
func (s *SecretBox) Encrypt(plaintext string) (string, error) {
	if s == nil || s.aead == nil {
		return "", errors.New("SecretBox belum diinisialisasi")
	}
	nonce := make([]byte, s.aead.NonceSize())
	if _, err := io.ReadFull(rand.Reader, nonce); err != nil {
		return "", fmt.Errorf("gagal membuat nonce acak: %w", err)
	}
	sealed := s.aead.Seal(nonce, nonce, []byte(plaintext), nil)
	return secretVersionPrefix + base64.StdEncoding.EncodeToString(sealed), nil
}

// Decrypt verifies the "v1:" prefix and decrypts the AES-256-GCM payload.
func (s *SecretBox) Decrypt(encoded string) (string, error) {
	if s == nil || s.aead == nil {
		return "", errors.New("SecretBox belum diinisialisasi")
	}
	if !strings.HasPrefix(encoded, secretVersionPrefix) {
		return "", errors.New("format ciphertext kredensial tidak valid: prefix versi tidak dikenali")
	}
	raw, err := base64.StdEncoding.DecodeString(strings.TrimPrefix(encoded, secretVersionPrefix))
	if err != nil {
		return "", fmt.Errorf("gagal decode base64 kredensial: %w", err)
	}
	nonceSize := s.aead.NonceSize()
	if len(raw) < nonceSize {
		return "", errors.New("ciphertext kredensial terlalu pendek")
	}
	nonce, ciphertext := raw[:nonceSize], raw[nonceSize:]
	plain, err := s.aead.Open(nil, nonce, ciphertext, nil)
	if err != nil {
		return "", fmt.Errorf("gagal mendekripsi kredensial (periksa PAYMENT_ENCRYPTION_KEY): %w", err)
	}
	return string(plain), nil
}

// MaskSecret obscures a secret key while retaining a short prefix and suffix hint.
func MaskSecret(secret string) string {
	s := strings.TrimSpace(secret)
	if s == "" {
		return ""
	}
	if len(s) <= 4 {
		return "****"
	}
	if len(s) <= 10 {
		return "****" + s[len(s)-2:]
	}
	prefixLen := 8
	if maxPrefix := len(s) - 6; prefixLen > maxPrefix {
		prefixLen = maxPrefix
	}
	return s[:prefixLen] + "..." + s[len(s)-4:]
}
