from django.contrib.auth import get_user_model, password_validation
from rest_framework import serializers


User = get_user_model()


class PasswordChangeSerializer(serializers.Serializer):
    old_password = serializers.CharField(write_only=True)
    new_password = serializers.CharField(write_only=True)
    new_password_confirm = serializers.CharField(write_only=True)

    def validate(self, attrs):
        if attrs.get('new_password') != attrs.get('new_password_confirm'):
            raise serializers.ValidationError({'new_password_confirm': 'Passwords do not match'})
        user = self.context.get('user')
        if not user or not user.check_password(attrs.get('old_password') or ''):
            raise serializers.ValidationError({'old_password': 'Old password is incorrect'})
        password_validation.validate_password(attrs.get('new_password'), user)
        return attrs

    def save(self, **kwargs):
        user = self.context['user']
        user.set_password(self.validated_data['new_password'])
        user.save(update_fields=['password'])
        return user
