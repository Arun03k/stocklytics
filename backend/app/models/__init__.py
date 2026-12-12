from sqlalchemy import BigInteger, Float, String
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column


class Base(DeclarativeBase):
    pass


class QuoteSample(Base):
    """One observation per symbol and feed timestamp."""
    __tablename__ = "quote_samples"
    symbol: Mapped[str] = mapped_column(String(10), primary_key=True)
    observed_at: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    price: Mapped[float] = mapped_column(Float)
    volume: Mapped[int] = mapped_column(BigInteger)
