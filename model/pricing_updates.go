package model

import (
	"cmp"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"maps"
	"math"
	"os"
	"path/filepath"
	"regexp"
	"slices"
	"strconv"
	"strings"
	"time"

	"github.com/QuantumNous/new-api/common"
)

// PricingUpdate contains only public model information, never expressions or
// channel details. Amounts are base USD prices before group multipliers.
type PricingUpdate struct {
	ID          string    `json:"id"`
	Category    string    `json:"category"`
	ModelName   string    `json:"model_name"`
	PublishDate time.Time `json:"publishDate"`
	Unit        string    `json:"unit,omitempty"`
	Before      *float64  `json:"before,omitempty"`
	After       *float64  `json:"after,omitempty"`
}

type pricingEvent struct {
	PricingUpdate
	Groups []string
}

type publishedPrice struct {
	Signature string
	Unit      string
	Amount    float64
	Groups    []string
}

// Serialized by updatePricingLock along with the model square snapshot.
type pricingJournal struct {
	path   string
	dirty  bool
	Prices map[string]publishedPrice
	Events []pricingEvent
}

var squareJournal *pricingJournal

// Only display a single price for an unconditional fixed tier. Everything
// else links to the full pricing breakdown instead of guessing a unit.
var flatTier = regexp.MustCompile(`^(?:v1:\s*)?tier\(\s*"[^"\\]*"\s*,\s*fixed\(\s*([0-9]+(?:\.[0-9]+)?)\s*\)\s*\)\s*(\*\s*image_count)?$`)

func modelSquarePrice(p Pricing) (publishedPrice, error) {
	price := publishedPrice{Groups: slices.Clone(p.EnableGroup)}
	slices.Sort(price.Groups)
	// Ignore inactive legacy prices, metadata, the cache version marker and
	// ordering of providers. A title or icon change isn't a price change.
	var terms []any
	expr := strings.TrimSpace(p.BillingExpr)
	switch {
	case expr != "":
		terms = []any{"expression", expr}
		if m := flatTier.FindStringSubmatch(expr); m != nil {
			if amount, err := strconv.ParseFloat(m[1], 64); err == nil && !math.IsInf(amount, 0) {
				price.Unit, price.Amount = "request", amount
				if m[2] != "" {
					price.Unit = "image"
				}
				terms = []any{price.Unit, amount}
			}
		}
	case p.QuotaType == 1:
		price.Unit, price.Amount = "request", p.ModelPrice
		terms = []any{price.Unit, price.Amount}
	default:
		terms = []any{"token", p.ModelRatio, p.CompletionRatio, p.CacheRatio, p.CreateCacheRatio,
			p.ImageRatio, p.AudioRatio, p.AudioCompletionRatio}
	}
	if len(p.BillingPluginVariants) > 0 {
		price.Unit = ""
		variants := make([][3]string, 0, len(p.BillingPluginVariants))
		for _, v := range p.BillingPluginVariants {
			variants = append(variants, [3]string{v.PluginKey, v.BillingMode, strings.TrimSpace(v.BillingExpr)})
		}
		slices.SortFunc(variants, func(a, b [3]string) int { return cmp.Compare(a[0], b[0]) })
		terms = append(terms, variants, p.OrdinaryPricing)
	}
	raw, err := common.Marshal(terms)
	if err != nil {
		return publishedPrice{}, err
	}
	sum := sha256.Sum256(raw)
	price.Signature = hex.EncodeToString(sum[:])
	return price, nil
}

func (j *pricingJournal) load() error {
	raw, err := os.ReadFile(j.path)
	if errors.Is(err, os.ErrNotExist) {
		return nil
	}
	if err != nil {
		return err
	}
	return common.Unmarshal(raw, j)
}

func (j *pricingJournal) record(rows []Pricing, now time.Time) error {
	initial := j.Prices == nil
	// Retain the last known price through temporary channel outages.
	changes := make(map[string]publishedPrice)
	var updates []pricingEvent
	for _, row := range rows {
		price, err := modelSquarePrice(row)
		if err != nil {
			return err
		}
		name := row.ModelName
		old, seen := j.Prices[name]
		if seen && old.Signature == price.Signature && slices.Equal(old.Groups, price.Groups) {
			continue
		}
		changes[name] = price
		if initial || seen && old.Signature == price.Signature {
			continue
		}
		id := sha256.Sum256([]byte(now.Format(time.RFC3339Nano) + ":" + name))
		event := PricingUpdate{
			ID:          hex.EncodeToString(id[:16]),
			ModelName:   name,
			Category:    "models",
			PublishDate: now,
		}
		if seen {
			event.Category = "prices"
			if price.Unit != "" && old.Unit == price.Unit && slices.Equal(old.Groups, price.Groups) && old.Amount != price.Amount {
				event.Unit, event.Before, event.After = price.Unit, &old.Amount, &price.Amount
			}
		}
		updates = append(updates, pricingEvent{PricingUpdate: event, Groups: price.Groups})
	}
	if !initial && len(changes) == 0 && !j.dirty {
		return nil
	}
	if initial {
		j.Prices = changes
	} else {
		maps.Copy(j.Prices, changes)
	}
	slices.SortFunc(updates, func(a, b pricingEvent) int { return cmp.Compare(a.ModelName, b.ModelName) })
	// A bulk import must not evict the price history.
	counts := make(map[string]int)
	j.Events = slices.DeleteFunc(append(updates, j.Events...), func(event pricingEvent) bool {
		counts[event.Category]++
		return counts[event.Category] > 100
	})
	if j.path == "" {
		return nil
	}
	// Keep serving the current feed and retry failed writes on the next refresh.
	j.dirty = true
	data, err := common.Marshal(j)
	if err != nil {
		return err
	}
	dir := filepath.Dir(j.path)
	if err := os.MkdirAll(dir, 0700); err != nil {
		return err
	}
	file, err := os.CreateTemp(dir, ".pricing-updates-*")
	if err != nil {
		return err
	}
	defer os.Remove(file.Name())
	_, err = file.Write(data)
	closeErr := file.Close()
	if err != nil || closeErr != nil {
		return errors.Join(err, closeErr)
	}
	if err := os.Rename(file.Name(), j.path); err != nil {
		return err
	}
	j.dirty = false
	return nil
}

func (j *pricingJournal) visible(rows []Pricing) []PricingUpdate {
	allowed := make(map[string][]string, len(rows))
	for _, p := range rows {
		allowed[p.ModelName] = p.EnableGroup
	}
	events := make([]PricingUpdate, 0)
	for _, event := range j.Events {
		// Check both current visibility and the audience at publication.
		if slices.ContainsFunc(allowed[event.ModelName], func(group string) bool {
			return slices.Contains(event.Groups, "all") || slices.Contains(event.Groups, group)
		}) {
			events = append(events, event.PricingUpdate)
		}
	}
	return events
}

func InitPricingUpdates(path string) {
	updatePricingLock.Lock()
	defer updatePricingLock.Unlock()
	journal := &pricingJournal{path: path}
	if err := journal.load(); err != nil {
		common.SysError(common.LogText("Failed to load model square updates: %v", err))
		// Preserve an unreadable file for recovery. This process can still
		// serve new updates in memory.
		journal = &pricingJournal{}
	}
	squareJournal = journal
}

// VisiblePricingUpdates receives the same group-filtered rows as /api/pricing.
func VisiblePricingUpdates(rows []Pricing) []PricingUpdate {
	updatePricingLock.Lock()
	defer updatePricingLock.Unlock()
	if squareJournal == nil {
		return []PricingUpdate{}
	}
	return squareJournal.visible(rows)
}
