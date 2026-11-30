/* Variant Preview Badges & Dots inside Product Cards */
.badge-variants {
  position: absolute;
  top: 0.6rem;
  right: 0.6rem;
  z-index: 1;
  background: rgba(255, 255, 255, 0.94);
  color: #111111;
  border: 1px solid #D4D4D8;
  font-size: 0.7rem;
  font-weight: 800;
  padding: 0.18rem 0.52rem;
  border-radius: 999px;
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.06);
}
.card-variants-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.35rem;
  margin-top: 0.3rem;
}
.card-dots {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
}
.card-dot {
  width: 0.85rem;
  height: 0.85rem;
  border-radius: 50%;
  border: 1px solid rgba(17, 17, 17, 0.25);
  display: inline-block;
}
.card-sizes {
  display: inline-flex;
  flex-wrap: wrap;
  gap: 0.22rem;
}
.card-size-chip {
  font-size: 0.68rem;
  font-weight: 700;
  color: #3F3F46;
  background: #F4F4F5;
  border: 1px solid #E4E4E7;
  padding: 0.08rem 0.38rem;
  border-radius: 5px;
}
.card-var-badge,
.card-var-more {
  font-size: 0.68rem;
  font-weight: 700;
  color: #1D4ED8;
}
