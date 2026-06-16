from django.contrib import admin
from django.contrib.auth.admin import UserAdmin
from .models import CustomUser, Club, ClubMembership


@admin.register(CustomUser)
class CustomUserAdmin(UserAdmin):
    pass


class ClubMembershipInline(admin.TabularInline):
    model = ClubMembership
    extra = 1
    autocomplete_fields = ['user']


@admin.register(Club)
class ClubAdmin(admin.ModelAdmin):
    list_display = ['name', 'created_by', 'created_at', 'member_count']
    search_fields = ['name', 'description']
    autocomplete_fields = ['created_by']
    inlines = [ClubMembershipInline]

    def member_count(self, obj):
        return obj.memberships.count()
    member_count.short_description = 'Members'


@admin.register(ClubMembership)
class ClubMembershipAdmin(admin.ModelAdmin):
    list_display = ['club', 'user', 'is_admin', 'joined_at']
    list_filter = ['club', 'is_admin']
    autocomplete_fields = ['club', 'user']
