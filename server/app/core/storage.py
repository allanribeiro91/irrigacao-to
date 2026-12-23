from functools import lru_cache
from typing import BinaryIO

import boto3
from botocore.config import Config
from botocore.exceptions import ClientError

from app.core.config import settings


class StorageService:

    def __init__(self) -> None:
        self.bucket = settings.s3_bucket

        self.client = boto3.client(
            "s3",
            endpoint_url=settings.s3_endpoint,
            aws_access_key_id=settings.s3_access_key,
            aws_secret_access_key=settings.s3_secret_key,
            region_name=settings.s3_region,
            config=Config(
                signature_version="s3v4",
                s3={
                    "addressing_style": "path",
                },
                connect_timeout=5,
                read_timeout=60,
                retries={
                    "max_attempts": 3,
                    "mode": "standard",
                },
            ),
        )

    # ========================================================
    # CONEXÃO
    # ========================================================

    def check_connection(self) -> bool:
        self.client.list_buckets()
        return True

    # ========================================================
    # BUCKET
    # ========================================================

    def ensure_bucket(self) -> None:
        try:
            self.client.head_bucket(
                Bucket=self.bucket,
            )

        except ClientError as exc:
            error_code = str(
                exc.response["Error"]["Code"]
            )

            if error_code not in (
                "404",
                "NoSuchBucket",
                "NotFound",
            ):
                raise

            params = {"Bucket": self.bucket}

            if settings.s3_region != "us-east-1":
                params["CreateBucketConfiguration"] = {
                    "LocationConstraint": settings.s3_region,
                }

            self.client.create_bucket(**params)

    # ========================================================
    # UPLOAD
    # ========================================================

    def upload_file(
        self,
        file: BinaryIO,
        object_key: str,
        content_type: str | None = None,
    ) -> str:

        file.seek(0)

        self.client.upload_fileobj(
            Fileobj=file,
            Bucket=self.bucket,
            Key=object_key,
            ExtraArgs={
                "ContentType": (
                    content_type
                    or "application/octet-stream"
                ),
            },
        )

        return object_key

    # ========================================================
    # DOWNLOAD
    # ========================================================
    def download_file(
        self,
        object_key: str,
        bucket: str | None = None,
    ) -> dict:

        return self.client.get_object(
            Bucket=bucket or self.bucket,
            Key=object_key,
        )

    # ========================================================
    # EXCLUSÃO
    # ========================================================
    def delete_file(
        self,
        object_key: str,
    ) -> None:

        self.client.delete_object(
            Bucket=self.bucket,
            Key=object_key,
        )

    # ========================================================
    # VERIFICAÇÃO
    # ========================================================
    def file_exists(
        self,
        object_key: str,
    ) -> bool:

        try:
            self.client.head_object(
                Bucket=self.bucket,
                Key=object_key,
            )

            return True

        except ClientError as exc:
            error_code = str(
                exc.response["Error"]["Code"]
            )

            if error_code in (
                "404",
                "NoSuchKey",
                "NotFound",
            ):
                return False

            raise

    # ========================================================
    # METADADOS
    # ========================================================

    def get_file_metadata(
        self,
        object_key: str,
    ) -> dict:

        return self.client.head_object(
            Bucket=self.bucket,
            Key=object_key,
        )


@lru_cache
def get_storage_service() -> StorageService:
    return StorageService()