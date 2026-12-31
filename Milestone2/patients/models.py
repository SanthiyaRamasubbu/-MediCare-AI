from django.db import models

class Patient(models.Model):
    GENDER_CHOICES = [
        ("Male", "Male"),
        ("Female", "Female"),
        ("Other", "Other"),
    ]

    LANGUAGE_CHOICES = [
        ("en", "English"),
        ("ta", "Tamil"),
        ("hi", "Hindi"),
    ]

    first_name = models.CharField(max_length=100)
    last_name = models.CharField(max_length=100)
    email = models.EmailField(unique=True)
    gender = models.CharField(max_length=10, choices=GENDER_CHOICES)
    medical_condition = models.TextField(blank=True)
    preferred_language = models.CharField(
        max_length=10,
        choices=LANGUAGE_CHOICES,
        default="en",
    )
    password = models.CharField(max_length=128)

    def __str__(self):
        return self.email
