from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    DATABASE_URL: str = "sqlite:///./tally_erp.db"
    TALLY_URL: str = "http://127.0.0.1:9000"
    TALLY_COMPANY: str = "AKFD JOB WORK"
    TALLY_PURCHASE_LEDGER: str = "Purchase Ledger"
    GEMINI_API_KEY: str = ""
    CORS_ORIGINS: str = "*"
    MAX_UPLOAD_SIZE_MB: int = 25

    class Config:
        env_file = ".env"
        extra = "ignore"


settings = Settings()
