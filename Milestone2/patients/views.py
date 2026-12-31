from django.http import HttpResponse

def home(request):
    return HttpResponse("Welcome to AI Healthcare Assistance Platform!")
